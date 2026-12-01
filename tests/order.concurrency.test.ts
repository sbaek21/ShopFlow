import { afterAll, beforeEach, expect, jest, test } from "@jest/globals";

import { pool, prisma } from "../src/config/prisma";
import { cancelOrder, createOrder } from "../src/modules/order/order.service";

const PRODUCT_ID = "race-test-product";

jest.setTimeout(20000);

// Start every test from a clean state: one product with stock = 1
beforeEach(async () => {
	await prisma.orderItem.deleteMany();
	await prisma.order.deleteMany();
	await prisma.product.deleteMany({ where: { id: PRODUCT_ID } });
	await prisma.user.deleteMany({ where: { email: { startsWith: "race-" } } });
	await prisma.product.create({
		data: { id: PRODUCT_ID, name: "Last item", price: 1000, stock: 1 },
	});
});

afterAll(async () => {
	await prisma.$disconnect();
	await pool.end();
});

// Bug 1: two buyers can both buy the last item
test("10 concurrent orders for the last item: exactly one succeeds", async () => {
	const users = await Promise.all(
		Array.from({ length: 10 }, (_, i) =>
			prisma.user.create({ data: { email: `race-${i}@test.dev`, passwordHash: "x" } }),
		),
	);

	const results = await Promise.allSettled(
		users.map((u) => createOrder({ userId: u.id, items: [{ productId: PRODUCT_ID, quantity: 1 }] })),
	);

	expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
	const product = await prisma.product.findUniqueOrThrow({ where: { id: PRODUCT_ID } });
	expect(product.stock).toBe(0);
});

// Bug 2: double-clicking Cancel restores stock more than once
test("5 concurrent cancels of the same order: stock is restored exactly once", async () => {
	const user = await prisma.user.create({
		data: { email: "race-canceller@test.dev", passwordHash: "x" },
	});
	const order = await createOrder({
		userId: user.id,
		items: [{ productId: PRODUCT_ID, quantity: 1 }],
	}); // stock is now 0

	const results = await Promise.allSettled(Array.from({ length: 5 }, () => cancelOrder(order.id, user.id)));

	expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
	const product = await prisma.product.findUniqueOrThrow({ where: { id: PRODUCT_ID } });
	expect(product.stock).toBe(1);
});
