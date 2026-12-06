/**
 * Offline evaluation of "frequently bought together" on the synthetic order log.
 *
 *   npm run eval:recs
 *
 * Time-based split: the oldest 80% of orders train the co-occurrence model, the
 * newest 20% are the test set. For every item in a multi-item test order we ask
 * for 5 recommendations and count a hit if any *other* item of that order is among
 * them (HitRate@5). The synthetic data has purchase structure built in, so this
 * validates the pipeline and compares methods; it is not a claim about real users.
 */
import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";

import { generateCatalog } from "../prisma/catalog";
import { generateTraffic, type SyntheticOrder } from "../prisma/synthetic";

const K = 5;

type Recommender = (productId: string) => string[];

function train(orders: SyntheticOrder[]) {
	const count = new Map<string, number>();
	const co = new Map<string, Map<string, number>>();
	for (const o of orders) {
		if (o.status === "CANCELLED") {
			continue;
		}
		const ids = [...new Set(o.items.map((i) => i.productId))];
		for (const a of ids) {
			count.set(a, (count.get(a) ?? 0) + 1);
			for (const b of ids) {
				if (a !== b) {
					const row = co.get(a) ?? new Map<string, number>();
					row.set(b, (row.get(b) ?? 0) + 1);
					co.set(a, row);
				}
			}
		}
	}

	return { count, co };
}

function main(): void {
	const catalog = generateCatalog();
	const category = new Map(catalog.map((p) => [p.id, p.category]));
	const { orders } = generateTraffic(catalog, { now: new Date("2026-12-01T00:00:00Z") });
	const sorted = [...orders].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
	const cut = Math.floor(sorted.length * 0.8);
	const { count, co } = train(sorted.slice(0, cut));
	const test = sorted.slice(cut).filter((o) => o.status !== "CANCELLED" && new Set(o.items.map((i) => i.productId)).size > 1);

	const popular = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);

	const cooc =
		(shrink: boolean, minSupport: number): Recommender =>
		(a) => {
			const row = co.get(a);
			if (!row) {
				return [];
			}

			return [...row.entries()]
				.filter(([, n]) => n >= minSupport)
				.map(([b, n]) => {
					const cosine = n / Math.sqrt((count.get(a) ?? 1) * (count.get(b) ?? 1));

					return { b, score: shrink ? cosine * (n / (n + 2)) : cosine };
				})
				.sort((x, y) => y.score - x.score || x.b.localeCompare(y.b))
				.slice(0, K)
				.map((x) => x.b);
		};

	const withFallback =
		(primary: Recommender): Recommender =>
		(a) => {
			const recs = primary(a);
			const fill = popular.filter((id) => id !== a && category.get(id) === category.get(a) && !recs.includes(id));

			return [...recs, ...fill].slice(0, K);
		};

	const methods: Record<string, Recommender> = {
		"Global best-sellers": (a) => popular.filter((id) => id !== a).slice(0, K),
		"Best-sellers in same category": (a) =>
			popular.filter((id) => id !== a && category.get(id) === category.get(a)).slice(0, K),
		"Co-occurrence (raw count)": (a) =>
			[...(co.get(a)?.entries() ?? [])]
				.sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
				.slice(0, K)
				.map(([b]) => b),
		"Co-occurrence (cosine)": cooc(false, 1),
		"Co-occurrence (cosine + shrinkage, support ≥ 2)": cooc(true, 2),
		"Shipped: cosine + shrinkage, category fallback": withFallback(cooc(true, 2)),
	};

	const lines = [
		"# Recommendation evaluation (bought together)",
		"",
		`- Orders: ${orders.length} synthetic (train ${cut}, test ${sorted.length - cut}; ${test.length} multi-item test orders)`,
		`- Metric: HitRate@${K}, plus coverage (share of queries with at least one recommendation)`,
		"",
		`| Method | HitRate@${K} | Coverage |`,
		"|---|---|---|",
	];

	for (const [name, rec] of Object.entries(methods)) {
		let hits = 0;
		let covered = 0;
		let total = 0;
		for (const o of test) {
			const ids = [...new Set(o.items.map((i) => i.productId))];
			for (const a of ids) {
				const recs = rec(a);
				total++;
				if (recs.length) {
					covered++;
				}
				if (ids.some((b) => b !== a && recs.includes(b))) {
					hits++;
				}
			}
		}
		lines.push(`| ${name} | ${(hits / total).toFixed(3)} | ${(covered / total).toFixed(3)} |`);
	}

	const report = lines.join("\n");
	console.log(report);
	const dir = join(__dirname, "results");
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, "recommendations.md"), `${report}\n`);
}

main();
