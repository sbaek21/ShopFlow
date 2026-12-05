/**
 * Seeds the catalog, demo accounts and demo orders.
 * Uses plain SQL through `pg` so it runs anywhere Postgres is reachable.
 *
 *   npm run seed
 */
import "dotenv/config";

import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import pkg from "pg";

import { generateCatalog } from "./catalog";

const { Pool } = pkg;

export async function seedCatalog(pool: InstanceType<typeof Pool>): Promise<number> {
	const products = generateCatalog();
	// Upsert in one statement per 100 rows
	for (let i = 0; i < products.length; i += 100) {
		const chunk = products.slice(i, i + 100);
		const values: unknown[] = [];
		const rows = chunk.map((p, j) => {
			const b = j * 8;
			values.push(p.id, p.name, p.brand, p.category, p.description, p.tags, p.price, p.stock);

			return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8})`;
		});
		// eslint-disable-next-line no-await-in-loop
		await pool.query(
			`INSERT INTO "Product" (id, name, brand, category, description, tags, price, stock)
			 VALUES ${rows.join(", ")}
			 ON CONFLICT (id) DO UPDATE SET
			   name = EXCLUDED.name, brand = EXCLUDED.brand, category = EXCLUDED.category,
			   description = EXCLUDED.description, tags = EXCLUDED.tags, price = EXCLUDED.price,
			   stock = EXCLUDED.stock`,
			values,
		);
	}

	return products.length;
}

async function upsertUser(
	pool: InstanceType<typeof Pool>,
	email: string,
	password: string,
	role: "CUSTOMER" | "ADMIN",
): Promise<string> {
	const hash = await bcrypt.hash(password, 10);
	const res = await pool.query<{ id: string }>(
		`INSERT INTO "User" (id, email, "passwordHash", role) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role
		 RETURNING id`,
		[randomUUID(), email, hash, role],
	);

	return res.rows[0].id;
}

async function createOrder(
	pool: InstanceType<typeof Pool>,
	userId: string,
	status: string,
	items: { productId: string; quantity: number; price: number }[],
	createdAt = new Date(),
): Promise<void> {
	const orderId = randomUUID();
	await pool.query(
		`INSERT INTO "Order" (id, "userId", status, "createdAt", "updatedAt", "cancelledAt")
		 VALUES ($1, $2, $3, $4, $4, $5)`,
		[orderId, userId, status, createdAt, status === "CANCELLED" ? createdAt : null],
	);
	for (const it of items) {
		// eslint-disable-next-line no-await-in-loop
		await pool.query(
			`INSERT INTO "OrderItem" (id, "orderId", "productId", quantity, "priceAtPurchase") VALUES ($1, $2, $3, $4, $5)`,
			[randomUUID(), orderId, it.productId, it.quantity, it.price],
		);
	}
}

export async function seedDemoAccounts(pool: InstanceType<typeof Pool>): Promise<void> {
	const demoId = await upsertUser(pool, "demo@shopflow.dev", "demo1234", "CUSTOMER");
	await upsertUser(pool, "admin@shopflow.dev", "admin1234", "ADMIN");

	const existing = await pool.query(`SELECT 1 FROM "Order" WHERE "userId" = $1 LIMIT 1`, [demoId]);
	if (existing.rowCount) {
		return;
	}
	await createOrder(pool, demoId, "PLACED", [
		{ productId: "p1", quantity: 1, price: 89 },
		{ productId: "p2", quantity: 2, price: 45 },
	]);
	await createOrder(pool, demoId, "CONFIRMED", [{ productId: "p5", quantity: 1, price: 79 }]);
	await createOrder(pool, demoId, "DELIVERED", [
		{ productId: "p8", quantity: 1, price: 129 },
		{ productId: "p4", quantity: 1, price: 39 },
	]);
	await createOrder(pool, demoId, "CANCELLED", [{ productId: "p7", quantity: 1, price: 49 }]);
}

async function main(): Promise<void> {
	const pool = new Pool({ connectionString: process.env.DATABASE_URL });
	try {
		const n = await seedCatalog(pool);
		console.log(`catalog: ${n} products`);
		await seedDemoAccounts(pool);
		console.log("demo accounts: demo@shopflow.dev / demo1234, admin@shopflow.dev / admin1234");
	} finally {
		await pool.end();
	}
}

if (require.main === module) {
	main().catch((e) => {
		console.error(e);
		process.exit(1);
	});
}
