import { pool } from "../../config/db";

/** "YYYY-MM-DD" for a Date, in UTC. */
export function utcDay(d: Date): string {
	return d.toISOString().slice(0, 10);
}

/**
 * Rebuilds the daily rollups for one UTC day from raw events and orders.
 * Search stats count sessions (searched / clicked a result for that query), so
 * clicks / searches is a click-through rate that can't exceed 100%.
 * Delete + insert inside one transaction makes it idempotent: re-running a day
 * (or backfilling a range) always converges to the same numbers.
 */
export async function rollupDay(day: string): Promise<{ products: number; queries: number }> {
	const client = await pool.connect();
	try {
		await client.query("BEGIN");
		await client.query(`DELETE FROM "DailyProductStat" WHERE date = $1::date`, [day]);
		await client.query(`DELETE FROM "DailySearchStat" WHERE date = $1::date`, [day]);

		const products = await client.query(
			`INSERT INTO "DailyProductStat" (date, "productId", views, carts, orders, units, revenue)
			 SELECT $1::date, x."productId",
			        SUM(x.views)::int, SUM(x.carts)::int, SUM(x.orders)::int, SUM(x.units)::int, SUM(x.revenue)::int
			 FROM (
			   SELECT e."productId",
			          COUNT(*) FILTER (WHERE e.type = 'product_view') AS views,
			          COUNT(*) FILTER (WHERE e.type = 'add_to_cart')  AS carts,
			          0 AS orders, 0 AS units, 0 AS revenue
			   FROM "Event" e
			   WHERE e."createdAt" >= $1::date AND e."createdAt" < $1::date + 1
			     AND e."productId" IS NOT NULL AND e.type IN ('product_view', 'add_to_cart')
			   GROUP BY e."productId"
			   UNION ALL
			   SELECT oi."productId", 0, 0,
			          COUNT(DISTINCT o.id), SUM(oi.quantity), SUM(oi.quantity * oi."priceAtPurchase")
			   FROM "Order" o JOIN "OrderItem" oi ON oi."orderId" = o.id
			   WHERE o."createdAt" >= $1::date AND o."createdAt" < $1::date + 1 AND o.status <> 'CANCELLED'
			   GROUP BY oi."productId"
			 ) x
			 GROUP BY x."productId"`,
			[day],
		);

		const queries = await client.query(
			`INSERT INTO "DailySearchStat" (date, query, searches, clicks, "zeroResults")
			 SELECT $1::date, query,
			        COUNT(DISTINCT "sessionId") FILTER (WHERE type = 'search')::int,
			        COUNT(DISTINCT "sessionId") FILTER (WHERE type = 'search_click')::int,
			        COUNT(*) FILTER (WHERE type = 'search' AND (props->>'resultCount')::int = 0)::int
			 FROM "Event"
			 WHERE "createdAt" >= $1::date AND "createdAt" < $1::date + 1
			   AND type IN ('search', 'search_click') AND query IS NOT NULL
			 GROUP BY query`,
			[day],
		);

		await client.query("COMMIT");

		return { products: products.rowCount ?? 0, queries: queries.rowCount ?? 0 };
	} catch (err) {
		await client.query("ROLLBACK");
		throw err;
	} finally {
		client.release();
	}
}

/** Rolls up every day in [from, to] inclusive. */
export async function rollupRange(from: Date, to: Date): Promise<number> {
	let days = 0;
	for (let d = new Date(utcDay(from)); d <= to; d = new Date(d.getTime() + 86_400_000)) {
		// eslint-disable-next-line no-await-in-loop
		await rollupDay(utcDay(d));
		days++;
	}

	return days;
}

/** Keeps today's and yesterday's rollups fresh while the server runs. */
export function scheduleRollups(intervalMs = 15 * 60 * 1000): NodeJS.Timeout {
	const run = () => {
		const now = new Date();
		rollupRange(new Date(now.getTime() - 86_400_000), now).catch((err: unknown) => {
			console.error("[analytics] rollup failed:", err);
		});
	};
	run();
	const timer = setInterval(run, intervalMs);
	timer.unref();

	return timer;
}
