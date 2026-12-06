import { afterAll, beforeAll, describe, expect, jest, test } from "@jest/globals";
import { randomUUID } from "crypto";
import express from "express";
import request from "supertest";

import { pool } from "../src/config/db";
import { errorHandler } from "../src/lib/errors";
import { rollupDay } from "../src/modules/analytics/rollup";
import eventsRouter from "../src/modules/events/events.routes";
import { insertEvents } from "../src/modules/events/events.service";
import { alsoViewed, boughtTogether } from "../src/modules/recommendations/recommendations.service";

jest.setTimeout(20000);

const app = express();
app.use(express.json());
app.use("/events", eventsRouter);
app.use(errorHandler);

// A fixed past day keeps these rows isolated from other tests' data
const DAY = "2020-01-15";
const at = (h: number) => new Date(`${DAY}T${String(h).padStart(2, "0")}:00:00Z`);
const P = { a: "rt-a", b: "rt-b", c: "rt-c", d: "rt-d" };
let userId = "";

async function order(items: string[], status = "DELIVERED"): Promise<void> {
	const id = randomUUID();
	await pool.query(
		`INSERT INTO "Order" (id, "userId", status, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $4)`,
		[id, userId, status, at(12)],
	);
	for (const productId of items) {
		// eslint-disable-next-line no-await-in-loop
		await pool.query(
			`INSERT INTO "OrderItem" (id, "orderId", "productId", quantity, "priceAtPurchase") VALUES ($1, $2, $3, 1, 10)`,
			[randomUUID(), id, productId],
		);
	}
}

beforeAll(async () => {
	await pool.query(`DELETE FROM "Event" WHERE "createdAt" >= $1::date AND "createdAt" < $1::date + 1`, [DAY]);
	await pool.query(`DELETE FROM "OrderItem" WHERE "productId" LIKE 'rt-%'`);
	await pool.query(`DELETE FROM "Order" WHERE "userId" IN (SELECT id FROM "User" WHERE email = 'rt-user@test.dev')`);
	await pool.query(`DELETE FROM "User" WHERE email = 'rt-user@test.dev'`);
	await pool.query(`DELETE FROM "Product" WHERE id LIKE 'rt-%'`);

	for (const id of Object.values(P)) {
		// eslint-disable-next-line no-await-in-loop
		await pool.query(`INSERT INTO "Product" (id, name, category, price, stock) VALUES ($1, $1, 'Test', 10, 5)`, [
			id,
		]);
	}
	userId = randomUUID();
	await pool.query(`INSERT INTO "User" (id, email, "passwordHash") VALUES ($1, 'rt-user@test.dev', 'x')`, [userId]);

	// a+b bought together 3 times, a+c once, one cancelled a+d (must be ignored)
	await order([P.a, P.b]);
	await order([P.a, P.b]);
	await order([P.a, P.b, P.c]);
	await order([P.a, P.d], "CANCELLED");

	await insertEvents([
		{ type: "product_view", sessionId: "rt-s1", productId: P.a, createdAt: at(10) },
		{ type: "product_view", sessionId: "rt-s1", productId: P.c, createdAt: at(10) },
		{ type: "product_view", sessionId: "rt-s2", productId: P.a, createdAt: at(11) },
		{ type: "product_view", sessionId: "rt-s2", productId: P.c, createdAt: at(11) },
		{ type: "add_to_cart", sessionId: "rt-s2", productId: P.a, createdAt: at(11) },
		{ type: "search", sessionId: "rt-s1", query: "Test Query", props: { resultCount: 3 }, createdAt: at(9) },
		{ type: "search", sessionId: "rt-s1", query: "test query", props: { resultCount: 3 }, createdAt: at(9) },
		{ type: "search_click", sessionId: "rt-s1", query: "test query", productId: P.a, createdAt: at(9) },
		{ type: "search", sessionId: "rt-s3", query: "nothing here", props: { resultCount: 0 }, createdAt: at(9) },
	]);
});

afterAll(async () => {
	await pool.end();
});

describe("daily rollup", () => {
	test("aggregates views, carts and non-cancelled sales per product; re-running is idempotent", async () => {
		await rollupDay(DAY);
		await rollupDay(DAY);

		const res = await pool.query(
			`SELECT "productId", views, carts, orders, units, revenue FROM "DailyProductStat" WHERE date = $1 ORDER BY "productId"`,
			[DAY],
		);
		const a = res.rows.find((r) => r.productId === P.a);
		expect(a).toMatchObject({ views: 2, carts: 1, orders: 3, units: 3, revenue: 30 });
		expect(res.rows.find((r) => r.productId === P.d)).toBeUndefined(); // only in a cancelled order
	});

	test("search stats normalize queries, count sessions and zero-result searches", async () => {
		const res = await pool.query(
			`SELECT query, searches, clicks, "zeroResults" FROM "DailySearchStat" WHERE date = $1`,
			[DAY],
		);
		const byQuery = new Map(res.rows.map((r) => [r.query, r]));
		expect(byQuery.get("test query")).toMatchObject({ searches: 1, clicks: 1, zeroResults: 0 });
		expect(byQuery.get("nothing here")).toMatchObject({ searches: 1, zeroResults: 1 });
	});
});

describe("recommendations", () => {
	test("bought together ranks the frequent pair and ignores cancelled orders", async () => {
		const recs = await boughtTogether(P.a, 5, 1);
		expect(recs[0].id).toBe(P.b);
		expect(recs.map((r) => r.id)).not.toContain(P.d);
	});

	test("minimum support filters one-off pairs", async () => {
		const recs = await boughtTogether(P.a, 5, 2);
		expect(recs.map((r) => r.id)).toEqual([P.b]);
	});

	test("also viewed uses same-session co-views", async () => {
		const recs = await alsoViewed(P.a);
		expect(recs.map((r) => r.id)).toEqual([P.c]);
	});
});

describe("POST /events", () => {
	test("accepts a batch of client events", async () => {
		const res = await request(app)
			.post("/events")
			.send({
				sessionId: "rt-client-session",
				events: [{ type: "product_view", productId: P.a, props: { source: "test" } }],
			});
		expect(res.status).toBe(202);
		await pool.query(`DELETE FROM "Event" WHERE "sessionId" = 'rt-client-session'`);
	});

	test("rejects server-only event types from clients", async () => {
		const res = await request(app)
			.post("/events")
			.send({ sessionId: "rt-client-session", events: [{ type: "order_placed" }] });
		expect(res.status).toBe(400);
	});
});
