import { pool } from "../../config/db";

const pct = (num: number, den: number): number => (den ? Math.round((num / den) * 1000) / 10 : 0);

/**
 * Admin dashboard metrics for the last `days` days.
 * KPIs and the funnel read raw events (exact distinct-session counts);
 * product and query tables read the daily rollups.
 */
export async function overview(days: number): Promise<Record<string, unknown>> {
	const since = `NOW() - make_interval(days => $1)`;

	const [kpis, funnel, daily, topProducts, topQueries, zeroResults, modes] = await Promise.all([
		pool.query<{ sessions: string; searches: string; orders: string; revenue: string; buyers: string }>(
			`SELECT
			   (SELECT COUNT(DISTINCT "sessionId") FROM "Event" WHERE "createdAt" >= ${since}) AS sessions,
			   (SELECT COUNT(*) FROM "Event" WHERE type = 'search' AND "createdAt" >= ${since}) AS searches,
			   (SELECT COUNT(*) FROM "Order" WHERE status <> 'CANCELLED' AND "createdAt" >= ${since}) AS orders,
			   (SELECT COALESCE(SUM(oi.quantity * oi."priceAtPurchase"), 0)
			      FROM "Order" o JOIN "OrderItem" oi ON oi."orderId" = o.id
			     WHERE o.status <> 'CANCELLED' AND o."createdAt" >= ${since}) AS revenue,
			   (SELECT COUNT(DISTINCT "sessionId") FROM "Event" WHERE type = 'order_placed' AND "createdAt" >= ${since}) AS buyers`,
			[days],
		),
		// Session-level funnel: each step counts sessions that reached it
		pool.query<{ step: string; sessions: string }>(
			`SELECT step, COUNT(DISTINCT "sessionId") AS sessions FROM (
			   SELECT "sessionId", 'visited' AS step FROM "Event" WHERE "createdAt" >= ${since}
			   UNION ALL SELECT "sessionId", 'viewed_product' FROM "Event" WHERE type = 'product_view' AND "createdAt" >= ${since}
			   UNION ALL SELECT "sessionId", 'added_to_cart' FROM "Event" WHERE type = 'add_to_cart' AND "createdAt" >= ${since}
			   UNION ALL SELECT "sessionId", 'ordered' FROM "Event" WHERE type = 'order_placed' AND "createdAt" >= ${since}
			 ) s GROUP BY step`,
			[days],
		),
		pool.query<{ day: string; orders: string; revenue: string; sessions: string }>(
			`WITH d AS (SELECT generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, '1 day')::date AS day)
			 SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
			        COALESCE(SUM(p.orders), 0) AS orders, COALESCE(SUM(p.revenue), 0) AS revenue,
			        (SELECT COUNT(DISTINCT "sessionId") FROM "Event" e
			          WHERE e."createdAt" >= d.day AND e."createdAt" < d.day + 1) AS sessions
			 FROM d LEFT JOIN "DailyProductStat" p ON p.date = d.day
			 GROUP BY d.day ORDER BY d.day`,
			[days],
		),
		pool.query(
			`SELECT s."productId", p.name, p.category,
			        SUM(s.views)::int AS views, SUM(s.carts)::int AS carts,
			        SUM(s.units)::int AS units, SUM(s.revenue)::int AS revenue
			 FROM "DailyProductStat" s JOIN "Product" p ON p.id = s."productId"
			 WHERE s.date >= CURRENT_DATE - ($1::int - 1)
			 GROUP BY s."productId", p.name, p.category
			 ORDER BY revenue DESC, views DESC LIMIT 10`,
			[days],
		),
		pool.query(
			`SELECT query, SUM(searches)::int AS searches, SUM(clicks)::int AS clicks
			 FROM "DailySearchStat" WHERE date >= CURRENT_DATE - ($1::int - 1)
			 GROUP BY query HAVING SUM(searches) > 0
			 ORDER BY searches DESC LIMIT 10`,
			[days],
		),
		// Demand the catalog doesn't serve: queries that returned nothing
		pool.query(
			`SELECT query, SUM("zeroResults")::int AS searches
			 FROM "DailySearchStat" WHERE date >= CURRENT_DATE - ($1::int - 1) AND "zeroResults" > 0
			 GROUP BY query ORDER BY searches DESC LIMIT 10`,
			[days],
		),
		// Online counterpart of the offline eval: click-through rate by retrieval mode
		pool.query<{ mode: string; searches: string; clicked: string }>(
			`WITH s AS (
			   SELECT id, "sessionId", query, props->>'modeUsed' AS mode, "createdAt"
			   FROM "Event" WHERE type = 'search' AND "createdAt" >= ${since}
			 )
			 SELECT s.mode, COUNT(*) AS searches,
			        COUNT(*) FILTER (WHERE EXISTS (
			          SELECT 1 FROM "Event" c
			          WHERE c.type = 'search_click' AND c."sessionId" = s."sessionId" AND c.query = s.query
			            AND c."createdAt" BETWEEN s."createdAt" AND s."createdAt" + INTERVAL '30 minutes'
			        )) AS clicked
			 FROM s GROUP BY s.mode ORDER BY s.mode`,
			[days],
		),
	]);

	const k = kpis.rows[0];
	const sessions = Number(k.sessions);
	const orders = Number(k.orders);
	const revenue = Number(k.revenue);
	const funnelMap = new Map(funnel.rows.map((r) => [r.step, Number(r.sessions)]));
	const steps = ["visited", "viewed_product", "added_to_cart", "ordered"];

	return {
		days,
		kpis: {
			sessions,
			searches: Number(k.searches),
			orders,
			revenue,
			averageOrderValue: orders ? Math.round(revenue / orders) : 0,
			conversionRate: pct(Number(k.buyers), sessions),
		},
		funnel: steps.map((step, i) => {
			const n = funnelMap.get(step) ?? 0;
			const prev = i === 0 ? n : (funnelMap.get(steps[i - 1]) ?? 0);

			return { step, sessions: n, fromPrevious: pct(n, prev) };
		}),
		daily: daily.rows.map((r) => ({
			day: r.day,
			orders: Number(r.orders),
			revenue: Number(r.revenue),
			sessions: Number(r.sessions),
		})),
		topProducts: topProducts.rows.map((r) => ({ ...r, viewToCart: pct(r.carts, r.views) })),
		topQueries: topQueries.rows.map((r) => ({ ...r, ctr: pct(r.clicks, r.searches) })),
		zeroResultQueries: zeroResults.rows,
		searchModes: modes.rows.map((r) => ({
			mode: r.mode,
			searches: Number(r.searches),
			ctr: pct(Number(r.clicked), Number(r.searches)),
		})),
	};
}
