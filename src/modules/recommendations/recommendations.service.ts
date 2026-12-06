import { pool } from "../../config/db";
import { findProductsByIds, type Product } from "../product/product.service";
import { similarProducts } from "../search/search.service";

export type Recommendation = Product & { score: number; reason: string };

/**
 * "Frequently bought together": item-to-item co-occurrence in non-cancelled orders.
 *
 *   score = co(A,B) / sqrt(orders(A) · orders(B))  ×  co(A,B) / (co(A,B) + 2)
 *
 * The cosine term keeps best-sellers from dominating every list; the second term
 * shrinks pairs seen only a couple of times (2 co-purchases out of 3 orders is weak
 * evidence). Pairs seen fewer than `minSupport` times are dropped.
 */
export async function boughtTogether(productId: string, limit = 6, minSupport = 2): Promise<Recommendation[]> {
	const res = await pool.query<{ productId: string; together: string; score: number }>(
		`WITH valid AS (
		   SELECT oi."orderId", oi."productId"
		   FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId"
		   WHERE o.status <> 'CANCELLED'
		   GROUP BY oi."orderId", oi."productId"
		 ),
		 counts AS (SELECT "productId", COUNT(*) AS n FROM valid GROUP BY "productId"),
		 pairs AS (
		   SELECT b."productId", COUNT(*) AS together
		   FROM valid a JOIN valid b ON a."orderId" = b."orderId" AND b."productId" <> a."productId"
		   WHERE a."productId" = $1
		   GROUP BY b."productId"
		   HAVING COUNT(*) >= $3
		 )
		 SELECT p."productId", p.together,
		        (p.together / SQRT(ca.n * cb.n)) * (p.together::float / (p.together + 2)) AS score
		 FROM pairs p
		 JOIN counts cb ON cb."productId" = p."productId"
		 JOIN counts ca ON ca."productId" = $1
		 ORDER BY score DESC, p."productId"
		 LIMIT $2`,
		[productId, limit, minSupport],
	);
	const scores = new Map(res.rows.map((r) => [r.productId, { score: r.score, n: Number(r.together) }]));
	const products = await findProductsByIds(res.rows.map((r) => r.productId));

	return products.map((p) => {
		const s = scores.get(p.id) as { score: number; n: number };

		return { ...p, score: Math.round(s.score * 1000) / 1000, reason: `bought together in ${s.n} orders` };
	});
}

/** "Customers who viewed this also viewed": co-views within the same session. */
export async function alsoViewed(productId: string, limit = 6): Promise<Recommendation[]> {
	const res = await pool.query<{ productId: string; sessions: string }>(
		`SELECT b."productId", COUNT(DISTINCT b."sessionId") AS sessions
		 FROM "Event" a
		 JOIN "Event" b ON b."sessionId" = a."sessionId" AND b.type = 'product_view' AND b."productId" <> a."productId"
		 WHERE a.type = 'product_view' AND a."productId" = $1 AND a."sessionId" <> 'unknown'
		 GROUP BY b."productId"
		 HAVING COUNT(DISTINCT b."sessionId") >= 2
		 ORDER BY sessions DESC, b."productId"
		 LIMIT $2`,
		[productId, limit],
	);
	const counts = new Map(res.rows.map((r) => [r.productId, Number(r.sessions)]));
	const products = await findProductsByIds(res.rows.map((r) => r.productId));

	return products.map((p) => ({
		...p,
		score: counts.get(p.id) ?? 0,
		reason: `viewed in the same session ${counts.get(p.id)} times`,
	}));
}

/** Popular items in the same category: cold-start fallback when there is no behavior data. */
async function popularInCategory(product: Product, limit: number): Promise<Recommendation[]> {
	const res = await pool.query<{ id: string }>(
		`SELECT p.id FROM "Product" p
		 LEFT JOIN (
		   SELECT oi."productId", SUM(oi.quantity) AS units
		   FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId" WHERE o.status <> 'CANCELLED'
		   GROUP BY oi."productId"
		 ) s ON s."productId" = p.id
		 WHERE p.category = $1 AND p.id <> $2 AND p.stock > 0
		 ORDER BY COALESCE(s.units, 0) DESC, p.id LIMIT $3`,
		[product.category, product.id, limit],
	);

	return (await findProductsByIds(res.rows.map((r) => r.id))).map((p) => ({
		...p,
		score: 0,
		reason: `popular in ${product.category}`,
	}));
}

export async function recommendationsFor(product: Product, limit = 6): Promise<Record<string, Recommendation[]>> {
	const [together, viewed, similar] = await Promise.all([
		boughtTogether(product.id, limit),
		alsoViewed(product.id, limit),
		similarProducts(product.id, limit).then((ps) =>
			ps.map((p) => ({ ...p, score: 0, reason: "similar description (embeddings)" })),
		),
	]);

	return {
		boughtTogether: together,
		alsoViewed: viewed,
		similar: similar.length ? similar : await popularInCategory(product, limit),
	};
}
