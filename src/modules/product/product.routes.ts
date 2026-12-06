import { Router } from "express";

import { categories, getById, list, recommendations } from "./product.controller";

const router = Router();

// Public: browsing the catalog doesn't require an account
router.get("/", list);
router.get("/categories", categories);
router.get("/:id", getById);
router.get("/:id/recommendations", recommendations);

export default router;
