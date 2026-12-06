import { Bm25Index, type Scored } from "./bm25";
import { reciprocalRankFusion, topKByCosine } from "./ranking";

export type SearchDoc = {
	id: string;
	name: string;
	brand: string;
	category: string;
	description: string;
	tags: string[];
};

export type SearchMode = "keyword" | "semantic" | "hybrid";

export type SearchOptions = {
	limit: number;
	category?: string;
	/** Candidates taken from each retriever before fusion. */
	candidates?: number;
	/** Semantic hits below this cosine similarity are dropped (keeps nonsense queries from returning noise). */
	minSemanticScore?: number;
};

/**
 * In-memory hybrid retrieval over the product catalog.
 * Keyword: field-weighted BM25. Semantic: cosine over sentence embeddings.
 * Hybrid: Reciprocal Rank Fusion of both lists.
 */
export class SearchIndex {
	private readonly bm25 = new Bm25Index();
	private readonly docs = new Map<string, SearchDoc>();
	private vectorIds: string[] = [];
	private matrix = new Float32Array(0);
	private dim = 0;

	constructor(docs: SearchDoc[]) {
		for (const d of docs) {
			this.docs.set(d.id, d);
			this.bm25.add(d.id, [
				{ text: d.name, weight: 3 },
				{ text: d.tags.join(" "), weight: 2 },
				{ text: `${d.brand} ${d.category}`, weight: 1 },
				{ text: d.description, weight: 1 },
			]);
		}
	}

	get size(): number {
		return this.docs.size;
	}

	get hasVectors(): boolean {
		return this.vectorIds.length > 0;
	}

	setVectors(vectors: Map<string, Float32Array>): void {
		const ids = [...vectors.keys()].filter((id) => this.docs.has(id));
		if (!ids.length) {
			return;
		}
		const dim = vectors.get(ids[0])?.length ?? 0;
		const matrix = new Float32Array(ids.length * dim);
		for (let i = 0; i < ids.length; i++) {
			matrix.set(vectors.get(ids[i]) as Float32Array, i * dim);
		}
		this.vectorIds = ids;
		this.matrix = matrix;
		this.dim = dim;
	}

	keyword(query: string, opts: SearchOptions): Scored[] {
		return this.filter(this.bm25.search(query), opts).slice(0, opts.limit);
	}

	semantic(queryVector: Float32Array, opts: SearchOptions): Scored[] {
		if (!this.hasVectors) {
			return [];
		}
		const all = topKByCosine(queryVector, this.vectorIds, this.matrix, this.dim, this.vectorIds.length);
		const min = opts.minSemanticScore ?? -Infinity;

		return this.filter(
			all.filter((r) => r.score >= min),
			opts,
		).slice(0, opts.limit);
	}

	hybrid(query: string, queryVector: Float32Array, opts: SearchOptions): Scored[] {
		const n = opts.candidates ?? 50;
		const keyword = this.keyword(query, { ...opts, limit: n });
		const semantic = this.semantic(queryVector, { ...opts, limit: n });

		return reciprocalRankFusion([{ results: keyword }, { results: semantic }]).slice(0, opts.limit);
	}

	/** Explains a query: which indexed terms it matched, including typo corrections. */
	explain(query: string): { term: string; weight: number }[] {
		return this.bm25.expandQuery(query);
	}

	private filter(results: Scored[], opts: SearchOptions): Scored[] {
		return opts.category ? results.filter((r) => this.docs.get(r.id)?.category === opts.category) : results;
	}
}
