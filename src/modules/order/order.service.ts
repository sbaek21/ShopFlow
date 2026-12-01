/* eslint-disable @typescript-eslint/explicit-module-boundary-types */
import { OrderStatus, Prisma } from "@prisma/client";

import { prisma } from "../../config/prisma";

export type CreateOrderInput = {
	userId: string;
	items: { productId: string; quantity: number }[];
};

// 허용된 상태 전이 정의
const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
	PLACED: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
	CONFIRMED: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
	SHIPPED: [OrderStatus.DELIVERED],
	DELIVERED: [],
	CANCELLED: [],
};

export async function createOrder(input: CreateOrderInput) {
	if (!input.items.length) {
		throw new Error("ITEMS_REQUIRED");
	}

	// Lock products in a consistent order so two multi-item orders can't deadlock
	const items = [...input.items].sort((a, b) => a.productId.localeCompare(b.productId));

	return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
		const itemsWithPrice: { productId: string; quantity: number; priceAtPurchase: number }[] = [];

		for (const it of items) {
			if (!Number.isInteger(it.quantity) || it.quantity <= 0) {
				throw new Error("INVALID_QUANTITY");
			}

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
				throw new Error(exists ? "INSUFFICIENT_STOCK" : "PRODUCT_NOT_FOUND");
			}

			// eslint-disable-next-line no-await-in-loop
			const product = await tx.product.findUniqueOrThrow({ where: { id: it.productId } });
			itemsWithPrice.push({
				productId: product.id,
				quantity: it.quantity,
				priceAtPurchase: product.price,
			});
		}

		return tx.order.create({
			data: {
				userId: input.userId,
				items: { create: itemsWithPrice },
			},
			include: { items: { include: { product: true } } },
		});
	});
}

export async function listMyOrders(userId: string) {
	return prisma.order.findMany({
		where: { userId },
		include: { items: { include: { product: true } } },
		orderBy: { createdAt: "desc" },
	});
}

export async function updateOrderStatus(orderId: string, userId: string, newStatus: OrderStatus) {
	const order = await prisma.order.findUnique({ where: { id: orderId } });
	if (!order) {
		throw new Error("ORDER_NOT_FOUND");
	}
	if (order.userId !== userId) {
		throw new Error("FORBIDDEN");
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
			throw new Error("INVALID_STATUS_TRANSITION");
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

		return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
	});
}

export async function cancelOrder(orderId: string, userId: string) {
	return updateOrderStatus(orderId, userId, OrderStatus.CANCELLED);
}
