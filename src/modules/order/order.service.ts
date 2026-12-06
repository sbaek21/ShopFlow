/* eslint-disable @typescript-eslint/explicit-module-boundary-types */
import { OrderStatus, Prisma } from "@prisma/client";

import { prisma } from "../../config/prisma";
import { errors } from "../../lib/errors";
import { track } from "../events/events.service";

export type CreateOrderInput = {
	userId: string;
	items: { productId: string; quantity: number }[];
	/** Client-generated key; retries with the same key return the original order instead of a duplicate. */
	idempotencyKey?: string;
	/** Analytics session that placed the order. */
	sessionId?: string;
};

// Allowed status transitions (the order state machine)
export const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
	PLACED: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
	CONFIRMED: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
	SHIPPED: [OrderStatus.DELIVERED],
	DELIVERED: [],
	CANCELLED: [],
};

const orderInclude = { items: { include: { product: true } } } as const;

function isUniqueViolation(err: unknown): boolean {
	return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export async function createOrder(input: CreateOrderInput) {
	if (!input.items.length) {
		throw errors.badRequest("ITEMS_REQUIRED", "items required");
	}

	if (input.idempotencyKey) {
		const existing = await prisma.order.findUnique({
			where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } },
			include: orderInclude,
		});
		if (existing) {
			return existing;
		}
	}

	// Merge duplicate lines, then lock products in a consistent order so two multi-item orders can't deadlock
	const merged = new Map<string, number>();
	for (const it of input.items) {
		if (!Number.isInteger(it.quantity) || it.quantity <= 0) {
			throw errors.badRequest("INVALID_QUANTITY", "invalid quantity");
		}
		merged.set(it.productId, (merged.get(it.productId) ?? 0) + it.quantity);
	}
	const items = [...merged.entries()]
		.map(([productId, quantity]) => ({ productId, quantity }))
		.sort((a, b) => a.productId.localeCompare(b.productId));

	try {
		const order = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
			const itemsWithPrice: { productId: string; quantity: number; priceAtPurchase: number }[] = [];

			for (const it of items) {
				// Check and decrement in ONE statement: Postgres re-checks stock under the row lock,
				// so concurrent orders can't both pass the check
				// eslint-disable-next-line no-await-in-loop
				const res = await tx.product.updateMany({
					where: { id: it.productId, stock: { gte: it.quantity } },
					data: { stock: { decrement: it.quantity } },
				});

				if (res.count === 0) {
					// eslint-disable-next-line no-await-in-loop
					const exists = await tx.product.findUnique({ where: { id: it.productId } });
					throw exists
						? errors.conflict("INSUFFICIENT_STOCK", `insufficient stock for ${exists.name}`)
						: errors.notFound("PRODUCT_NOT_FOUND", `product ${it.productId} not found`);
				}

				// eslint-disable-next-line no-await-in-loop
				const product = await tx.product.findUniqueOrThrow({ where: { id: it.productId } });
				itemsWithPrice.push({ productId: product.id, quantity: it.quantity, priceAtPurchase: product.price });
			}

			return tx.order.create({
				data: {
					userId: input.userId,
					idempotencyKey: input.idempotencyKey,
					items: { create: itemsWithPrice },
				},
				include: orderInclude,
			});
		});

		// Only a newly created order is tracked; idempotent replays return above or in the catch
		track({
			type: "order_placed",
			sessionId: input.sessionId ?? "unknown",
			userId: input.userId,
			props: {
				orderId: order.id,
				items: order.items.length,
				total: order.items.reduce(
					(sum: number, i: { priceAtPurchase: number; quantity: number }) =>
						sum + i.priceAtPurchase * i.quantity,
					0,
				),
			},
		});

		return order;
	} catch (err) {
		// Two concurrent retries with the same key: the loser's transaction (including its
		// stock decrement) rolls back on the unique index, and it returns the winner's order.
		if (input.idempotencyKey && isUniqueViolation(err)) {
			return prisma.order.findUniqueOrThrow({
				where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } },
				include: orderInclude,
			});
		}
		throw err;
	}
}

export async function listMyOrders(userId: string) {
	return prisma.order.findMany({
		where: { userId },
		include: orderInclude,
		orderBy: { createdAt: "desc" },
	});
}

export async function listAllOrders(opts: { status?: OrderStatus; limit: number; offset: number }) {
	const where = opts.status ? { status: opts.status } : {};
	const [orders, total] = await Promise.all([
		prisma.order.findMany({
			where,
			include: { ...orderInclude, user: { select: { email: true } } },
			orderBy: { createdAt: "desc" },
			take: opts.limit,
			skip: opts.offset,
		}),
		prisma.order.count({ where }),
	]);

	return { orders, total };
}

/**
 * Moves an order to `newStatus` if the state machine allows it.
 * `actor.userId` is checked for ownership unless the actor is an admin.
 */
export async function transitionOrder(
	orderId: string,
	newStatus: OrderStatus,
	actor: { userId: string; isAdmin: boolean },
) {
	const order = await prisma.order.findUnique({ where: { id: orderId } });
	if (!order) {
		throw errors.notFound("ORDER_NOT_FOUND", "order not found");
	}
	if (!actor.isAdmin && order.userId !== actor.userId) {
		throw errors.forbidden();
	}

	// Every status that is allowed to move to newStatus (e.g., CANCELLED ← PLACED, CONFIRMED)
	const allowedFrom = (Object.keys(VALID_TRANSITIONS) as OrderStatus[]).filter((s) =>
		VALID_TRANSITIONS[s].includes(newStatus),
	);

	return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
		// Conditional update: only ONE concurrent request can win the transition.
		// The others re-check the WHERE after the winner commits and match 0 rows.
		const res = await tx.order.updateMany({
			where: { id: orderId, status: { in: allowedFrom } },
			data: {
				status: newStatus,
				cancelledAt: newStatus === OrderStatus.CANCELLED ? new Date() : undefined,
			},
		});
		if (res.count === 0) {
			throw errors.conflict("INVALID_STATUS_TRANSITION", `cannot move order to ${newStatus}`);
		}

		if (newStatus === OrderStatus.CANCELLED) {
			const orderItems = await tx.orderItem.findMany({
				where: { orderId },
				orderBy: { productId: "asc" }, // same lock order as createOrder
			});
			for (const item of orderItems) {
				// eslint-disable-next-line no-await-in-loop
				await tx.product.update({
					where: { id: item.productId },
					data: { stock: { increment: item.quantity } },
				});
			}
		}

		return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude });
	});
}

/** Customers may only cancel their own orders. */
export async function cancelOrder(orderId: string, userId: string) {
	return transitionOrder(orderId, OrderStatus.CANCELLED, { userId, isAdmin: false });
}

/** Admin-only: CONFIRMED → SHIPPED → DELIVERED, or cancel on the customer's behalf. */
export async function adminUpdateStatus(orderId: string, adminId: string, newStatus: OrderStatus) {
	return transitionOrder(orderId, newStatus, { userId: adminId, isAdmin: true });
}
