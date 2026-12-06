import { type Request, type Response, Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import { optionalAuth } from "../../middlewares/auth.middleware";

import { EVENT_TYPES, insertEvents } from "./events.service";

const router = Router();

// Server-side events (search, order_placed, order_cancelled) are recorded by their
// own endpoints, so clients may only send interaction events.
const CLIENT_EVENT_TYPES = EVENT_TYPES.filter((t) => !["search", "order_placed", "order_cancelled"].includes(t)) as [
	string,
	...string[],
];

const batchSchema = z.object({
	sessionId: z.string().min(8).max(64),
	events: z
		.array(
			z.object({
				type: z.enum(CLIENT_EVENT_TYPES),
				productId: z.string().max(64).optional(),
				query: z.string().max(200).optional(),
				props: z.record(z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
			}),
		)
		.min(1)
		.max(50),
});

const limiter = rateLimit({
	windowMs: 60 * 1000,
	max: 120,
	standardHeaders: true,
	legacyHeaders: false,
});

// POST /events  { sessionId, events: [{ type: "product_view", productId, props: { source: "search" } }] }
router.post("/", limiter, optionalAuth, async (req: Request, res: Response) => {
	const { sessionId, events } = batchSchema.parse(req.body ?? {});
	await insertEvents(
		events.map((e) => ({
			type: e.type as (typeof EVENT_TYPES)[number],
			sessionId,
			userId: req.user?.sub ?? null,
			productId: e.productId,
			query: e.query,
			props: e.props,
		})),
	);
	res.status(202).json({ accepted: events.length });
});

export default router;
