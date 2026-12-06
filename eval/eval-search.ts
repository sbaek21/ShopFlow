/**
 * Offline search evaluation: keyword vs. semantic vs. hybrid.
 *
 *   npm run eval:search                                   # all-MiniLM-L6-v2
 *   npm run eval:search -- --model Xenova/paraphrase-multilingual-MiniLM-L12-v2
 *   npm run eval:search -- --keyword-only                 # no model download
 *
 * Runs entirely in memory on the deterministic catalog, so no database is needed.
 * Writes a markdown report to eval/results/<model>.md
 */
import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { performance } from "perf_hooks";

import { createTransformersEmbedder, DEFAULT_EMBEDDING_MODEL, productEmbeddingText } from "../src/modules/search/embedder";
import { mean, mrrAtK, ndcgAtK, percentile, precisionAtK } from "../src/modules/search/metrics";
import { type SearchMode, SearchIndex } from "../src/modules/search/search.index";
import { generateCatalog } from "../prisma/catalog";

import { type EvalQuery, gradeProducts, QUERIES, type Slice } from "./queries";

const K = 10;

type Row = { q: EvalQuery; mode: SearchMode; ndcg: number; mrr: number; p: number; top: string[]; ms: number };

function arg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`);

	return i === -1 ? undefined : process.argv[i + 1];
}

function fmt(x: number): string {
	return x.toFixed(3);
}

async function main(): Promise<void> {
	const keywordOnly = process.argv.includes("--keyword-only");
	const model = arg("model") ?? process.env.EMBEDDING_MODEL ?? DEFAULT_EMBEDDING_MODEL;

	const catalog = generateCatalog();
	const index = new SearchIndex(catalog);
	const byId = new Map(catalog.map((p) => [p.id, p]));

	let embedQuery: ((text: string) => Promise<Float32Array>) | null = null;
	const modes: SearchMode[] = ["keyword"];

	if (!keywordOnly) {
		console.log(`loading ${model} ...`);
		const embedder = await createTransformersEmbedder(model);
		const t0 = performance.now();
		const vectors = await embedder.embed(catalog.map(productEmbeddingText));
		console.log(`embedded ${catalog.length} products in ${((performance.now() - t0) / 1000).toFixed(1)}s (dim ${embedder.dim})`);
		index.setVectors(new Map(catalog.map((p, i) => [p.id, vectors[i]])));
		embedQuery = async (text) => (await embedder.embed([text]))[0];
		modes.push("semantic", "hybrid");
	}

	const rows: Row[] = [];
	for (const query of QUERIES) {
		const grades = gradeProducts(query, catalog);
		// eslint-disable-next-line no-await-in-loop
		const qvec = embedQuery ? await embedQuery(query.q) : null;

		for (const mode of modes) {
			const t0 = performance.now();
			const results =
				mode === "keyword"
					? index.keyword(query.q, { limit: K })
					: mode === "semantic"
						? index.semantic(qvec as Float32Array, { limit: K })
						: index.hybrid(query.q, qvec as Float32Array, { limit: K });
			const ms = performance.now() - t0;
			const ranked = results.map((r) => r.id);
			rows.push({
				q: query,
				mode,
				ndcg: ndcgAtK(ranked, grades, K),
				mrr: mrrAtK(ranked, grades, K),
				p: precisionAtK(ranked, grades, K),
				top: ranked.slice(0, 3),
				ms,
			});
		}
	}

	const slices: (Slice | "all")[] = ["all", "exact", "attribute", "paraphrase", "typo", "korean"];
	const lines: string[] = [];
	lines.push(`# Search evaluation`, "");
	lines.push(`- Catalog: ${catalog.length} products, ${QUERIES.length} labeled queries`);
	lines.push(`- Embedding model: ${keywordOnly ? "(none, keyword only)" : model}`);
	lines.push(`- Metrics @${K}: nDCG (graded 0/1/2), MRR (first exact match), P (precision over exact matches)`, "");
	lines.push(`| Slice | n | ${modes.map((m) => `${m} nDCG | ${m} MRR | ${m} P`).join(" | ")} |`);
	lines.push(`|---|---|${modes.map(() => "---|---|---").join("|")}|`);

	for (const s of slices) {
		const qs = QUERIES.filter((qq) => s === "all" || qq.slice === s);
		const cells = modes.map((m) => {
			const r = rows.filter((row) => row.mode === m && (s === "all" || row.q.slice === s));

			return `${fmt(mean(r.map((x) => x.ndcg)))} | ${fmt(mean(r.map((x) => x.mrr)))} | ${fmt(mean(r.map((x) => x.p)))}`;
		});
		lines.push(`| **${s}** | ${qs.length} | ${cells.join(" | ")} |`);
	}

	lines.push("", "## Retrieval latency (ranking only, excludes query embedding)", "");
	for (const m of modes) {
		const ms = rows.filter((r) => r.mode === m).map((r) => r.ms);
		lines.push(`- ${m}: p50 ${percentile(ms, 50).toFixed(2)} ms, p95 ${percentile(ms, 95).toFixed(2)} ms`);
	}

	// Queries where the best mode still misses, for error analysis
	const best = modes[modes.length - 1];
	const misses = rows.filter((r) => r.mode === best && r.ndcg < 0.5);
	lines.push("", `## Hardest queries for ${best} (nDCG < 0.5)`, "");
	if (!misses.length) {
		lines.push("None.");
	}
	for (const r of misses) {
		const names = r.top.map((id) => byId.get(id)?.name ?? id).join("; ");
		lines.push(`- \`${r.q.q}\` (${r.q.slice}): nDCG ${fmt(r.ndcg)}; top-3: ${names || "(no results)"}`);
	}

	const report = lines.join("\n");
	console.log(`\n${report}`);

	const dir = join(__dirname, "results");
	mkdirSync(dir, { recursive: true });
	const file = join(dir, `${keywordOnly ? "keyword-only" : model.replace(/[^\w.-]+/g, "_")}.md`);
	writeFileSync(file, `${report}\n`);
	console.log(`\nwrote ${file}`);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
