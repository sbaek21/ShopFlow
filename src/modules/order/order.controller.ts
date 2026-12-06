import type { Request, Response } from "express";
import { z } from "zod";

import { errors } from "../../lib/errors";
import { sessionIdOf } from "../../lib/session";
import { track } from "../events/events.service";

import { adminUpdateStatus, cancelOrder, createOrder, listAllOrders, listMyOrders } from "./order.service";

const createOrderSchema = z.object({
	items: z
		.array(
			z.object({
				productId: z.string().min(1),
				quantity: z.number().int().positive().max(100),
			}),
		)
		.min(1, "items required")
		.max(50),
});

const idempotencyKeySchema = z.string().min(8).max(128).optional();

const orderStatus = z.enum(["PLACED", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"]);

const updateStatusSchema = z.object({ status: orderStatus });

const listQuerySchema = z.object({
	status: orderStatus.optional(),
	limit: z.coerce.number().int().min(1).max(100).default(20),
	offset: z.coerce.number().int().min(0).default(0),
});

function userId(req: Request): string {
	if (!req.user) {
		throw errors.unauthorized();
	}

	return req.user.sub;
}

export async function create(req: Request, res: Response): Promise<void> {
	const { items } = createOrderSchema.parse(req.body ?? {});
	const idempotencyKey = idempotencyKeySchema.parse(req.header("Idempotency-Key") ?? undefined);

	const order = await createOrder({ userId: userId(req), items, idempotencyKey, sessionId: sessionIdOf(req) });
	res.status(201).json(order);
}

export async function me(req: Request, res: Response): Promise<void> {
	res.json(await listMyOrders(userId(req)));
}

export async function cancel(req: Request, res: Response): Promise<void> {
	const order = await cancelOrder(req.params.id as string, userId(req));
	res.json(order);
	track({ type: "order_cancelled", sessionId: sessionIdOf(req), userId: order.userId, props: { orderId: order.id } });
}

// Admin: CONFIRMED → SHIPPED → DELIVERED (requireAdmin runs before this)
export async function updateStatus(req: Request, res: Response): Promise<void> {
	const { status } = updateStatusSchema.parse(req.body ?? {});
	res.json(await adminUpdateStatus(req.params.id as string, userId(req), status));
}

export async function listAll(req: Request, res: Response): Promise<void> {
	res.json(await listAllOrders(listQuerySchema.parse(req.query)));
}
