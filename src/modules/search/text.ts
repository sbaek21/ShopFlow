const STOPWORDS = new Set([
	"a",
	"an",
	"and",
	"are",
	"as",
	"at",
	"be",
	"by",
	"for",
	"from",
	"i",
	"in",
	"is",
	"it",
	"its",
	"me",
	"my",
	"of",
	"on",
	"or",
	"so",
	"that",
	"the",
	"this",
	"to",
	"up",
	"while",
	"with",
	"without",
	"you",
	"your",
	"something",
	"want",
	"need",
	"looking",
	"good",
	"best",
	"all",
	"can",
	"will",
	"when",
	"what",
]);

/** Very light stemmer: plural "s" only, so "headphones" and "headphone" match. */
function stem(token: string): string {
	if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss") && !/\d/.test(token)) {
		return token.slice(0, -1);
	}

	return token;
}

/**
 * Lowercases, splits on non-alphanumerics (Hangul kept), and also emits the joined
 * form of hyphenated words, so "usb-c" matches both "usb c" and "usbc".
 */
export function tokenize(text: string): string[] {
	const lower = text.toLowerCase();
	const tokens: string[] = [];

	for (const m of lower.matchAll(/[a-z0-9]+(?:-[a-z0-9]+)+/g)) {
		tokens.push(m[0].replace(/-/g, ""));
	}
	for (const raw of lower.split(/[^a-z0-9가-힣]+/)) {
		if (raw && !STOPWORDS.has(raw)) {
			tokens.push(raw);
		}
	}

	return tokens.map(stem);
}

/** Optimal string alignment distance (Levenshtein + adjacent transpositions), with early exit. */
export function editDistance(a: string, b: string, max: number): number {
	if (Math.abs(a.length - b.length) > max) {
		return max + 1;
	}
	const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
	for (let j = 1; j <= b.length; j++) {
		d[0][j] = j;
	}
	for (let i = 1; i <= a.length; i++) {
		let rowMin = Infinity;
		for (let j = 1; j <= b.length; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
				d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
			}
			rowMin = Math.min(rowMin, d[i][j]);
		}
		if (rowMin > max) {
			return max + 1;
		}
	}

	return d[a.length][b.length];
}
