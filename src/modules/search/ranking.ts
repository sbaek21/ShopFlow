import type { Scored } from "./bm25";

/**
 * Reciprocal Rank Fusion: score(d) = Σ_lists w / (k + rank(d)).
 * Uses ranks only, so BM25 scores and cosine similarities never need to be
 * put on the same scale. k = 60 is the value from the original RRF paper.
 */
export function reciprocalRankFusion(lists: { results: Scored[]; weight?: number }[], k = 60): Scored[] {
	const fused = new Map<string, number>();
	for (const { results, weight = 1 } of lists) {
		results.forEach((r, i) => {
			fused.set(r.id, (fused.get(r.id) ?? 0) + weight / (k + i + 1));
		});
	}

	return [...fused.entries()]
		.map(([id, score]) => ({ id, score }))
		.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

/** Top-k by dot product. Vectors are L2-normalized, so this is cosine similarity. */
export function topKByCosine(
	query: Float32Array,
	ids: string[],
	matrix: Float32Array,
	dim: number,
	k: number,
): Scored[] {
	const scores: Scored[] = new Array(ids.length);
	for (let i = 0; i < ids.length; i++) {
		let dot = 0;
		const off = i * dim;
		for (let j = 0; j < dim; j++) {
			dot += query[j] * matrix[off + j];
		}
		scores[i] = { id: ids[i], score: dot };
	}

	return scores.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, k);
}
