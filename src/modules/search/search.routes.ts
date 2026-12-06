import { type Request, type Response, Router } from "express";
import { z } from "zod";

import { sessionIdOf } from "../../lib/session";
import { optionalAuth, requireAdmin, requireAuth } from "../../middlewares/auth.middleware";
import { track } from "../events/events.service";

import { initSearch, searchProducts, searchStatus } from "./search.service";

const router = Router();

const searchQuerySchema = z.object({
	q: z.string().trim().min(1).max(200),
	mode: z.enum(["keyword", "semantic", "hybrid"]).default("hybrid"),
	limit: z.coerce.number().int().min(1).max(50).default(20),
	category: z.string().max(50).optional(),
	inStock: z
		.enum(["true", "false"])
		.optional()
		.transform((v) => v === "true"),
});

// GET /search?q=quiet keyboard&mode=hybrid
router.get("/", optionalAuth, async (req: Request, res: Response) => {
	const input = searchQuerySchema.parse(req.query);
	const result = await searchProducts(input);
	res.json(result);

	track({
		type: "search",
		sessionId: sessionIdOf(req),
		userId: req.user?.sub,
		query: input.q,
		props: {
			resultCount: result.results.length,
			modeRequested: result.modeRequested,
			modeUsed: result.modeUsed,
			latencyMs: result.latencyMs,
			category: input.category ?? null,
		},
	});
});

router.get("/status", (_req: Request, res: Response) => {
	res.json(searchStatus());
});

// Rebuild the index after catalog changes
router.post("/reindex", requireAuth, requireAdmin, async (_req: Request, res: Response) => {
	await initSearch();
	res.json(searchStatus());
});

export default router;
