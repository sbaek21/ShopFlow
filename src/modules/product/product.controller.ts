import type { Request, Response } from "express";
import { z } from "zod";

import { errors } from "../../lib/errors";
import { recommendationsFor } from "../recommendations/recommendations.service";

import { findProduct, listCategories, listProducts } from "./product.service";

const listQuerySchema = z.object({
	category: z.string().max(50).optional(),
	inStock: z
		.enum(["true", "false"])
		.optional()
		.transform((v) => v === "true"),
	minPrice: z.coerce.number().int().min(0).optional(),
	maxPrice: z.coerce.number().int().min(0).optional(),
	sort: z.enum(["name", "price_asc", "price_desc", "popular"]).default("name"),
	limit: z.coerce.number().int().min(1).max(100).default(24),
	offset: z.coerce.number().int().min(0).default(0),
});

export async function list(req: Request, res: Response): Promise<void> {
	const input = listQuerySchema.parse(req.query);
	const { products, total } = await listProducts(input);
	res.json({ products, total, limit: input.limit, offset: input.offset });
}

export async function categories(_req: Request, res: Response): Promise<void> {
	res.json(await listCategories());
}

export async function getById(req: Request, res: Response): Promise<void> {
	const product = await findProduct(req.params.id as string);
	if (!product) {
		throw errors.notFound("PRODUCT_NOT_FOUND", "product not found");
	}
	res.json(product);
}

export async function recommendations(req: Request, res: Response): Promise<void> {
	const product = await findProduct(req.params.id as string);
	if (!product) {
		throw errors.notFound("PRODUCT_NOT_FOUND", "product not found");
	}
	res.json(await recommendationsFor(product));
}
