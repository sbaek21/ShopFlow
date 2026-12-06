import { editDistance, tokenize } from "./text";

export type Scored = { id: string; score: number };

export type Bm25Field = { text: string; weight: number };

/**
 * BM25 over weighted fields (a simplified BM25F: a field with weight w counts its
 * terms w times). Query terms missing from the vocabulary are corrected to the
 * closest indexed term within a small edit distance, so typos still match.
 */
export class Bm25Index {
	private readonly docIds: string[] = [];
	private readonly docTf: Map<string, number>[] = [];
	private readonly docLen: number[] = [];
	private readonly postings = new Map<string, number[]>(); // term → doc indexes
	private avgLen = 0;

	constructor(
		private readonly k1 = 1.2,
		private readonly b = 0.75,
	) {}

	add(id: string, fields: Bm25Field[]): void {
		const tf = new Map<string, number>();
		let len = 0;
		for (const f of fields) {
			for (const t of tokenize(f.text)) {
				tf.set(t, (tf.get(t) ?? 0) + f.weight);
				len += f.weight;
			}
		}
		const idx = this.docIds.length;
		this.docIds.push(id);
		this.docTf.push(tf);
		this.docLen.push(len);
		for (const t of tf.keys()) {
			const list = this.postings.get(t);
			if (list) {
				list.push(idx);
			} else {
				this.postings.set(t, [idx]);
			}
		}
		this.avgLen = this.docLen.reduce((s, l) => s + l, 0) / this.docLen.length;
	}

	get size(): number {
		return this.docIds.length;
	}

	/** Maps each query token to an indexed term (itself, or a typo correction) with a confidence weight. */
	expandQuery(query: string): { term: string; weight: number }[] {
		const out: { term: string; weight: number }[] = [];
		for (const qt of new Set(tokenize(query))) {
			if (this.postings.has(qt)) {
				out.push({ term: qt, weight: 1 });
				continue;
			}
			if (qt.length < 4 || /^\d+$/.test(qt)) {
				continue;
			}
			const maxDist = qt.length >= 8 ? 2 : 1;
			let best: { term: string; dist: number; df: number } | null = null;
			for (const [term, list] of this.postings) {
				const dist = editDistance(qt, term, maxDist);
				if (dist <= maxDist && (!best || dist < best.dist || (dist === best.dist && list.length > best.df))) {
					best = { term, dist, df: list.length };
				}
			}
			if (best) {
				out.push({ term: best.term, weight: best.dist === 1 ? 0.8 : 0.6 });
			}
		}

		return out;
	}

	search(query: string, limit = Infinity): Scored[] {
		const scores = new Map<number, number>();
		for (const { term, weight } of this.expandQuery(query)) {
			const idf = this.idf(term);
			for (const idx of this.postings.get(term) ?? []) {
				const tf = this.docTf[idx].get(term) ?? 0;
				const norm = tf + this.k1 * (1 - this.b + (this.b * this.docLen[idx]) / this.avgLen);
				scores.set(idx, (scores.get(idx) ?? 0) + weight * idf * ((tf * (this.k1 + 1)) / norm));
			}
		}

		return [...scores.entries()]
			.map(([idx, score]) => ({ id: this.docIds[idx], score }))
			.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
			.slice(0, limit);
	}

	private idf(term: string): number {
		const df = this.postings.get(term)?.length ?? 0;

		return Math.log(1 + (this.docIds.length - df + 0.5) / (df + 0.5));
	}
}
