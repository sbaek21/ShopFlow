import { type Request, type Response, Router } from "express";
import { z } from "zod";

import { requireAdmin, requireAuth } from "../../middlewares/auth.middleware";

import { overview } from "./analytics.service";
import { rollupRange } from "./rollup";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/overview", async (req: Request, res: Response) => {
	const { days } = z.object({ days: z.coerce.number().int().min(1).max(90).default(30) }).parse(req.query);
	res.json(await overview(days));
});

// Recompute rollups for a date range (backfill after a bug fix or late events)
router.post("/rollup", async (req: Request, res: Response) => {
	const { from, to } = z
		.object({ from: z.coerce.date(), to: z.coerce.date().default(() => new Date()) })
		.parse(req.body ?? {});
	const days = await rollupRange(from, to);
	res.json({ days });
});

export default router;
