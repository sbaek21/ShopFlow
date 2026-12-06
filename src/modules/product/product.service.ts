import { pool } from "../../config/db";

export type Product = {
	id: string;
	name: string;
	brand: string;
	category: string;
	description: string;
	tags: string[];
	price: number;
	stock: number;
};

export type ListProductsInput = {
	category?: string;
	inStock?: boolean;
	minPrice?: number;
	maxPrice?: number;
	sort: "name" | "price_asc" | "price_desc" | "popular";
	limit: number;
	offset: number;
};

const COLUMNS = `p.id, p.name, p.brand, p.category, p.description, p.tags, p.price, p.stock`;

const ORDER_BY: Record<ListProductsInput["sort"], string> = {
	name: "p.name ASC",
	price_asc: "p.price ASC, p.name ASC",
	price_desc: "p.price DESC, p.name ASC",
	// Units sold in non-cancelled orders
	popular: "COALESCE(s.units, 0) DESC, p.name ASC",
};

export async function listProducts(input: ListProductsInput): Promise<{ products: Product[]; total: number }> {
	const where: string[] = [];
	const params: unknown[] = [];
	const add = (sql: string, value: unknown) => {
		params.push(value);
		where.push(sql.replace("?", `$${params.length}`));
	};

	if (input.category) {
		add("p.category = ?", input.category);
	}
	if (input.inStock) {
		where.push("p.stock > 0");
	}
	if (input.minPrice !== undefined) {
		add("p.price >= ?", input.minPrice);
	}
	if (input.maxPrice !== undefined) {
		add("p.price <= ?", input.maxPrice);
	}

	const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
	const salesJoin =
		input.sort === "popular"
			? `LEFT JOIN (
					SELECT oi."productId", SUM(oi.quantity) AS units
					FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId"
					WHERE o.status <> 'CANCELLED'
					GROUP BY oi."productId"
				) s ON s."productId" = p.id`
			: "";

	const listParams = [...params, input.limit, input.offset];
	const [rows, count] = await Promise.all([
		pool.query<Product>(
			`SELECT ${COLUMNS} FROM "Product" p ${salesJoin} ${whereSql}
			 ORDER BY ${ORDER_BY[input.sort]}
			 LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
			listParams,
		),
		pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM "Product" p ${whereSql}`, params),
	]);

	return { products: rows.rows, total: Number(count.rows[0].total) };
}

export async function findProduct(id: string): Promise<Product | null> {
	const res = await pool.query<Product>(`SELECT ${COLUMNS} FROM "Product" p WHERE p.id = $1`, [id]);

	return res.rows[0] ?? null;
}

export async function findProductsByIds(ids: string[]): Promise<Product[]> {
	if (!ids.length) {
		return [];
	}
	const res = await pool.query<Product>(`SELECT ${COLUMNS} FROM "Product" p WHERE p.id = ANY($1)`, [ids]);
	const byId = new Map(res.rows.map((p) => [p.id, p]));

	// Preserve the caller's ranking order
	return ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
}

export async function listCategories(): Promise<{ category: string; count: number }[]> {
	const res = await pool.query<{ category: string; count: string }>(
		`SELECT category, COUNT(*) AS count FROM "Product" GROUP BY category ORDER BY category`,
	);

	return res.rows.map((r) => ({ category: r.category, count: Number(r.count) }));
}
