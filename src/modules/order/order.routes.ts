import { Router } from "express";

import { requireAdmin, requireAuth } from "../../middlewares/auth.middleware";

import { cancel, create, listAll, me, updateStatus } from "./order.controller";

const router = Router();

router.post("/", requireAuth, create);
router.get("/me", requireAuth, me);
router.post("/:id/cancel", requireAuth, cancel);

// Admin only
router.get("/", requireAuth, requireAdmin, listAll);
router.patch("/:id/status", requireAuth, requireAdmin, updateStatus);

export default router;
