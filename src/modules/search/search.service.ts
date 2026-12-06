import { createHash } from "crypto";
import { performance } from "perf_hooks";

import { pool } from "../../config/db";
import { findProductsByIds, type Product } from "../product/product.service";

import { createTransformersEmbedder, DEFAULT_EMBEDDING_MODEL, type Embedder, productEmbeddingText } from "./embedder";
import { type SearchDoc, SearchIndex, type SearchMode } from "./search.index";

type SemanticState = "disabled" | "loading" | "ready" | "failed";

const state: {
	index: SearchIndex | null;
	embedder: Embedder | null;
	semantic: SemanticState;
	semanticError?: string;
	builtAt?: Date;
	keywordBuild: Promise<SearchDoc[]> | null;
	fullBuild: Promise<void> | null;
} = { index: null, embedder: null, semantic: "disabled", keywordBuild: null, fullBuild: null };

type EmbedderFactory = () => Promise<Embedder>;

let embedderFactory: EmbedderFactory = async () =>
	createTransformersEmbedder(process.env.EMBEDDING_MODEL ?? DEFAULT_EMBEDDING_MODEL);

/** Tests inject a fake embedder so they never download a model. */
export function setEmbedderFactory(factory: EmbedderFactory): void {
	embedderFactory = factory;
}

function semanticEnabled(): boolean {
	return (process.env.SEMANTIC_SEARCH ?? "on") !== "off";
}

function hashText(text: string): string {
	return createHash("sha1").update(text).digest("hex");
}

async function loadDocs(): Promise<SearchDoc[]> {
	const res = await pool.query<SearchDoc>(`SELECT id, name, brand, category, description, tags FROM "Product"`);

	return res.rows;
}

/**
 * Loads stored vectors for the current model and embeds only products whose
 * text is new or changed, so a restart doesn't re-embed the whole catalog.
 */
async function syncEmbeddings(docs: SearchDoc[], embedder: Embedder): Promise<Map<string, Float32Array>> {
	const stored = await pool.query<{ productId: string; textHash: string; vector: number[] }>(
		`SELECT "productId", "textHash", vector FROM "ProductEmbedding" WHERE model = $1`,
		[embedder.model],
	);
	const byId = new Map(stored.rows.map((r) => [r.productId, r]));
	const vectors = new Map<string, Float32Array>();
	const stale: { doc: SearchDoc; text: string; hash: string }[] = [];

	for (const doc of docs) {
		const text = productEmbeddingText(doc);
		const hash = hashText(text);
		const row = byId.get(doc.id);
		if (row && row.textHash === hash && row.vector.length === embedder.dim) {
			vectors.set(doc.id, Float32Array.from(row.vector));
		} else {
			stale.push({ doc, text, hash });
		}
	}

	if (stale.length) {
		const t0 = performance.now();
		const embedded = await embedder.embed(stale.map((s) => s.text));
		for (let i = 0; i < stale.length; i++) {
			vectors.set(stale[i].doc.id, embedded[i]);
			// eslint-disable-next-line no-await-in-loop
			await pool.query(
				`INSERT INTO "ProductEmbedding" ("productId", model, "textHash", vector, "updatedAt")
				 VALUES ($1, $2, $3, $4, NOW())
				 ON CONFLICT ("productId", model) DO UPDATE
				 SET "textHash" = EXCLUDED."textHash", vector = EXCLUDED.vector, "updatedAt" = NOW()`,
				[stale[i].doc.id, embedder.model, stale[i].hash, Array.from(embedded[i])],
			);
		}
		// eslint-disable-next-line no-console
		console.log(`[search] embedded ${stale.length} products in ${Math.round(performance.now() - t0)} ms`);
	}

	return vectors;
}

/** BM25 only: ready in milliseconds. */
async function buildKeyword(): Promise<SearchDoc[]> {
	const docs = await loadDocs();
	const index = new SearchIndex(docs);
	Object.assign(state, { index, builtAt: new Date() });

	return docs;
}

/** Loads the embedding model and attaches vectors to the current index. */
async function buildSemantic(docs: SearchDoc[]): Promise<void> {
	if (!semanticEnabled()) {
		Object.assign(state, { semantic: "disabled" });

		return;
	}
	Object.assign(state, { semantic: "loading" });
	try {
		const embedder = state.embedder ?? (await embedderFactory());
		const vectors = await syncEmbeddings(docs, embedder);
		state.index?.setVectors(vectors);
		Object.assign(state, { embedder, semantic: "ready", semanticError: undefined });
	} catch (err) {
		// Model download or inference failed: keep serving keyword results
		Object.assign(state, { semantic: "failed", semanticError: err instanceof Error ? err.message : String(err) });
		console.error("[search] semantic search unavailable, falling back to keyword:", err);
	}
}

/** Builds (or rebuilds) the full index. Concurrent callers share one build. */
export async function initSearch(): Promise<void> {
	if (!state.fullBuild) {
		const keyword = buildKeyword();
		state.keywordBuild = keyword;
		state.fullBuild = keyword.then(buildSemantic).finally(() => {
			Object.assign(state, { fullBuild: null, keywordBuild: null });
		});
	}

	return state.fullBuild;
}

async function getIndex(): Promise<SearchIndex> {
	if (state.index) {
		return state.index;
	}
	// First request before startup finished: wait for BM25, not for the model
	void initSearch();
	await state.keywordBuild;

	return state.index as unknown as SearchIndex;
}

export type SearchResult = {
	query: string;
	modeRequested: SearchMode;
	modeUsed: SearchMode;
	results: (Product & { score: number })[];
	correctedTerms: string[];
	latencyMs: number;
};

export async function searchProducts(input: {
	q: string;
	mode: SearchMode;
	limit: number;
	category?: string;
	inStock?: boolean;
}): Promise<SearchResult> {
	const t0 = performance.now();
	const index = await getIndex();

	const semanticReady = state.semantic === "ready" && state.embedder && index.hasVectors;
	const modeUsed: SearchMode = input.mode !== "keyword" && !semanticReady ? "keyword" : input.mode;

	// Over-fetch so the in-stock filter (applied on fresh DB rows) still fills the page
	const opts = {
		limit: input.inStock ? input.limit * 3 : input.limit,
		category: input.category,
		minSemanticScore: 0.2,
	};
	let ranked;
	if (modeUsed === "keyword") {
		ranked = index.keyword(input.q, opts);
	} else {
		const [qvec] = await (state.embedder as Embedder).embed([input.q]);
		ranked = modeUsed === "semantic" ? index.semantic(qvec, opts) : index.hybrid(input.q, qvec, opts);
	}

	const scores = new Map(ranked.map((r) => [r.id, r.score]));
	let products = await findProductsByIds(ranked.map((r) => r.id));
	if (input.inStock) {
		products = products.filter((p) => p.stock > 0);
	}

	const corrected = index
		.explain(input.q)
		.filter((t) => t.weight < 1)
		.map((t) => t.term);

	return {
		query: input.q,
		modeRequested: input.mode,
		modeUsed,
		results: products.slice(0, input.limit).map((p) => ({ ...p, score: scores.get(p.id) ?? 0 })),
		correctedTerms: corrected,
		latencyMs: Math.round((performance.now() - t0) * 10) / 10,
	};
}

/** Products closest to this one in embedding space ("similar items"). */
export async function similarProducts(productId: string, limit: number): Promise<Product[]> {
	const index = await getIndex();
	const res = await pool.query<{ vector: number[] }>(
		`SELECT vector FROM "ProductEmbedding" WHERE "productId" = $1 AND model = $2`,
		[productId, state.embedder?.model ?? ""],
	);
	if (!res.rowCount || state.semantic !== "ready") {
		return [];
	}
	const ranked = index.semantic(Float32Array.from(res.rows[0].vector), { limit: limit + 1 });

	return findProductsByIds(ranked.map((r) => r.id).filter((id) => id !== productId)).then((ps) => ps.slice(0, limit));
}

export function searchStatus(): Record<string, unknown> {
	return {
		documents: state.index?.size ?? 0,
		builtAt: state.builtAt ?? null,
		semantic: state.semantic,
		semanticError: state.semanticError,
		model:
			state.embedder?.model ??
			(semanticEnabled() ? (process.env.EMBEDDING_MODEL ?? DEFAULT_EMBEDDING_MODEL) : null),
		vectors: state.index?.hasVectors ?? false,
	};
}

/** Test helper: forget the in-memory index. */
export function resetSearchState(): void {
	state.index = null;
	state.embedder = null;
	state.semantic = "disabled";
	state.semanticError = undefined;
	state.keywordBuild = null;
	state.fullBuild = null;
}
