/**
 * Ranking metrics for offline search evaluation.
 * `grades` maps a document id to its graded relevance (0 = not relevant, 1 = partial, 2 = exact).
 */

export function dcg(gains: number[]): number {
	return gains.reduce((sum, g, i) => sum + (2 ** g - 1) / Math.log2(i + 2), 0);
}

export function ndcgAtK(ranked: string[], grades: Map<string, number>, k: number): number {
	const gains = ranked.slice(0, k).map((id) => grades.get(id) ?? 0);
	const ideal = [...grades.values()].sort((a, b) => b - a).slice(0, k);
	const idcg = dcg(ideal);

	return idcg === 0 ? 0 : dcg(gains) / idcg;
}

/** Reciprocal rank of the first result with grade >= minGrade (0 if none in the top k). */
export function mrrAtK(ranked: string[], grades: Map<string, number>, k: number, minGrade = 2): number {
	const idx = ranked.slice(0, k).findIndex((id) => (grades.get(id) ?? 0) >= minGrade);

	return idx === -1 ? 0 : 1 / (idx + 1);
}

/**
 * Precision@k normalized by the number of relevant docs that exist, so a query
 * with only 3 relevant products can still score 1.0.
 */
export function precisionAtK(ranked: string[], grades: Map<string, number>, k: number, minGrade = 2): number {
	const relevant = [...grades.values()].filter((g) => g >= minGrade).length;
	if (relevant === 0) {
		return 0;
	}
	const hits = ranked.slice(0, k).filter((id) => (grades.get(id) ?? 0) >= minGrade).length;

	return hits / Math.min(k, relevant);
}

export function mean(xs: number[]): number {
	return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
}

export function percentile(xs: number[], p: number): number {
	if (!xs.length) {
		return 0;
	}
	const sorted = [...xs].sort((a, b) => a - b);

	return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}
