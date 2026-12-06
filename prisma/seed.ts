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

import { rollupRange } from "../src/modules/analytics/rollup";
import { pool } from "../src/config/db";

import { generateCatalog } from "./catalog";
import { generateTraffic } from "./synthetic";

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

/** Inserts rows in chunks with one multi-row INSERT per chunk. */
async function insertRows(
	pool: InstanceType<typeof Pool>,
	sql: (placeholders: string) => string,
	rows: unknown[][],
	chunk = 500,
): Promise<void> {
	for (let i = 0; i < rows.length; i += chunk) {
		const part = rows.slice(i, i + chunk);
		const width = part[0].length;
		const placeholders = part
			.map((_, r) => `(${Array.from({ length: width }, (__, c) => `$${r * width + c + 1}`).join(", ")})`)
			.join(", ");
		// eslint-disable-next-line no-await-in-loop
		await pool.query(sql(placeholders), part.flat());
	}
}

/** Simulated shoppers, orders and events (skipped if already seeded). */
export async function seedSyntheticTraffic(pool: InstanceType<typeof Pool>): Promise<string> {
	const existing = await pool.query(`SELECT 1 FROM "User" WHERE email LIKE 'shopper-%' LIMIT 1`);
	if (existing.rowCount) {
		return "synthetic traffic: already seeded (skipped)";
	}

	const { users, orders, events } = generateTraffic(generateCatalog());
	const hash = await bcrypt.hash(randomUUID(), 10); // synthetic accounts can't log in

	await insertRows(pool, (v) => `INSERT INTO "User" (id, email, "passwordHash", role) VALUES ${v}`, users.map((u) => [u.id, u.email, hash, "CUSTOMER"]));
	await insertRows(
		pool,
		(v) => `INSERT INTO "Order" (id, "userId", status, "createdAt", "updatedAt", "cancelledAt") VALUES ${v}`,
		orders.map((o) => [o.id, o.userId, o.status, o.createdAt, o.createdAt, o.status === "CANCELLED" ? o.createdAt : null]),
	);
	await insertRows(
		pool,
		(v) => `INSERT INTO "OrderItem" (id, "orderId", "productId", quantity, "priceAtPurchase") VALUES ${v}`,
		orders.flatMap((o) => o.items.map((it) => [randomUUID(), o.id, it.productId, it.quantity, it.price])),
	);
	await insertRows(
		pool,
		(v) => `INSERT INTO "Event" (type, "sessionId", "userId", "productId", query, props, "createdAt") VALUES ${v}`,
		events.map((e) => [e.type, e.sessionId, e.userId, e.productId, e.query, JSON.stringify(e.props), e.createdAt]),
	);

	return `synthetic traffic: ${users.length} shoppers, ${orders.length} orders, ${events.length} events`;
}

async function main(): Promise<void> {
	try {
		const n = await seedCatalog(pool);
		console.log(`catalog: ${n} products`);
		await seedDemoAccounts(pool);
		console.log("demo accounts: demo@shopflow.dev / demo1234, admin@shopflow.dev / admin1234");
		if (!process.argv.includes("--no-synthetic")) {
			console.log(await seedSyntheticTraffic(pool));
			const days = await rollupRange(new Date(Date.now() - 31 * 86_400_000), new Date());
			console.log(`analytics rollups: ${days} days`);
		}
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
