import { afterAll, beforeAll, describe, expect, jest, test } from "@jest/globals";
import jwt from "jsonwebtoken";
import request from "supertest";

import app from "../src/app";
import { pool, prisma } from "../src/config/prisma";

process.env.JWT_SECRET = process.env.JWT_SECRET ?? "test-secret";
jest.setTimeout(20000);

const PRODUCT_ID = "api-test-product";
let customerToken = "";
let otherToken = "";
let adminToken = "";

function sign(sub: string, email: string, role: "CUSTOMER" | "ADMIN"): string {
	return jwt.sign({ sub, email, role }, process.env.JWT_SECRET as string, { expiresIn: "1h" });
}

beforeAll(async () => {
	await prisma.orderItem.deleteMany({ where: { productId: PRODUCT_ID } });
	await prisma.order.deleteMany({ where: { user: { email: { startsWith: "api-" } } } });
	await prisma.user.deleteMany({ where: { email: { startsWith: "api-" } } });
	await prisma.product.deleteMany({ where: { id: PRODUCT_ID } });
	await prisma.product.create({ data: { id: PRODUCT_ID, name: "API test item", price: 10, stock: 100 } });

	const [customer, other, admin] = await Promise.all([
		prisma.user.create({ data: { email: "api-customer@test.dev", passwordHash: "x" } }),
		prisma.user.create({ data: { email: "api-other@test.dev", passwordHash: "x" } }),
		prisma.user.create({ data: { email: "api-admin@test.dev", passwordHash: "x", role: "ADMIN" } }),
	]);
	customerToken = sign(customer.id, customer.email, "CUSTOMER");
	otherToken = sign(other.id, other.email, "CUSTOMER");
	adminToken = sign(admin.id, admin.email, "ADMIN");
});

afterAll(async () => {
	await prisma.$disconnect();
	await pool.end();
});

describe("POST /orders validation", () => {
	test("missing items → 400, not 500", async () => {
		const res = await request(app).post("/orders").set("Authorization", `Bearer ${customerToken}`).send({});
		expect(res.status).toBe(400);
		expect(res.body.error).toBe("VALIDATION_ERROR");
	});

	test("non-integer quantity → 400", async () => {
		const res = await request(app)
			.post("/orders")
			.set("Authorization", `Bearer ${customerToken}`)
			.send({ items: [{ productId: PRODUCT_ID, quantity: 1.5 }] });
		expect(res.status).toBe(400);
	});

	test("no token → 401", async () => {
		const res = await request(app)
			.post("/orders")
			.send({ items: [{ productId: PRODUCT_ID, quantity: 1 }] });
		expect(res.status).toBe(401);
	});
});

describe("idempotency", () => {
	test("same Idempotency-Key sent 5 times concurrently → one order, stock decremented once", async () => {
		const before = await prisma.product.findUniqueOrThrow({ where: { id: PRODUCT_ID } });
		const key = "idem-key-concurrent-0001";

		const responses = await Promise.all(
			Array.from({ length: 5 }, () =>
				request(app)
					.post("/orders")
					.set("Authorization", `Bearer ${customerToken}`)
					.set("Idempotency-Key", key)
					.send({ items: [{ productId: PRODUCT_ID, quantity: 2 }] }),
			),
		);

		expect(responses.every((r) => r.status === 201)).toBe(true);
		expect(new Set(responses.map((r) => r.body.id)).size).toBe(1);

		const after = await prisma.product.findUniqueOrThrow({ where: { id: PRODUCT_ID } });
		expect(after.stock).toBe(before.stock - 2);
	});
});

describe("authorization", () => {
	test("customer cannot mark their own order SHIPPED (admin only)", async () => {
		const created = await request(app)
			.post("/orders")
			.set("Authorization", `Bearer ${customerToken}`)
			.send({ items: [{ productId: PRODUCT_ID, quantity: 1 }] });

		const res = await request(app)
			.patch(`/orders/${created.body.id}/status`)
			.set("Authorization", `Bearer ${customerToken}`)
			.send({ status: "SHIPPED" });
		expect(res.status).toBe(403);
	});

	test("admin can walk PLACED → CONFIRMED → SHIPPED → DELIVERED, but not skip states", async () => {
		const created = await request(app)
			.post("/orders")
			.set("Authorization", `Bearer ${customerToken}`)
			.send({ items: [{ productId: PRODUCT_ID, quantity: 1 }] });
		const id = created.body.id as string;
		const patch = (status: string) =>
			request(app).patch(`/orders/${id}/status`).set("Authorization", `Bearer ${adminToken}`).send({ status });

		expect((await patch("SHIPPED")).status).toBe(409); // PLACED → SHIPPED skips CONFIRMED
		expect((await patch("CONFIRMED")).status).toBe(200);
		expect((await patch("SHIPPED")).status).toBe(200);
		expect((await patch("DELIVERED")).status).toBe(200);
		expect((await patch("CANCELLED")).status).toBe(409); // delivered orders can't be cancelled
	});

	test("another customer cannot cancel my order", async () => {
		const created = await request(app)
			.post("/orders")
			.set("Authorization", `Bearer ${customerToken}`)
			.send({ items: [{ productId: PRODUCT_ID, quantity: 1 }] });

		const res = await request(app)
			.post(`/orders/${created.body.id}/cancel`)
			.set("Authorization", `Bearer ${otherToken}`);
		expect(res.status).toBe(403);
	});
});
