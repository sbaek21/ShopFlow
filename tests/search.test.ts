import { describe, expect, test } from "@jest/globals";

import { Bm25Index } from "../src/modules/search/bm25";
import { mrrAtK, ndcgAtK, precisionAtK } from "../src/modules/search/metrics";
import { reciprocalRankFusion, topKByCosine } from "../src/modules/search/ranking";
import { SearchIndex } from "../src/modules/search/search.index";
import { editDistance, tokenize } from "../src/modules/search/text";

describe("tokenize", () => {
	test("lowercases, drops stopwords, stems plurals", () => {
		expect(tokenize("The Wireless Headphones for travel")).toEqual(["wireless", "headphone", "travel"]);
	});

	test("hyphenated words match both joined and split forms", () => {
		expect(tokenize("USB-C hub")).toEqual(expect.arrayContaining(["usbc", "usb", "c", "hub"]));
	});

	test("keeps Hangul tokens", () => {
		expect(tokenize("무선 마우스")).toEqual(["무선", "마우스"]);
	});
});

describe("editDistance", () => {
	test("counts insertions, substitutions and transpositions", () => {
		expect(editDistance("wirless", "wireless", 2)).toBe(1);
		expect(editDistance("vaccum", "vacuum", 2)).toBe(1);
		expect(editDistance("form", "from", 2)).toBe(1); // transposition
	});

	test("exits early beyond max", () => {
		expect(editDistance("keyboard", "speaker", 1)).toBe(2);
	});
});

describe("Bm25Index", () => {
	const index = new Bm25Index();
	index.add("kb", [{ text: "Wireless Mechanical Keyboard", weight: 3 }]);
	index.add("mouse", [{ text: "Wireless Mouse", weight: 3 }]);
	index.add("lamp", [{ text: "Desk Lamp", weight: 3 }]);

	test("ranks the document matching more (and rarer) terms first", () => {
		const res = index.search("wireless keyboard");
		expect(res[0].id).toBe("kb");
		expect(res.map((r) => r.id)).not.toContain("lamp");
	});

	test("corrects typos to indexed terms", () => {
		expect(index.expandQuery("wirless keybaord").map((t) => t.term)).toEqual(["wireless", "keyboard"]);
		expect(index.search("keybaord")[0].id).toBe("kb");
	});

	test("unknown terms return nothing instead of everything", () => {
		expect(index.search("refrigerator")).toEqual([]);
	});
});

describe("reciprocalRankFusion", () => {
	test("a document ranked well by both lists beats one ranked first by only one", () => {
		const fused = reciprocalRankFusion([
			{
				results: [
					{ id: "a", score: 9 },
					{ id: "b", score: 5 },
				],
			},
			{
				results: [
					{ id: "c", score: 0.9 },
					{ id: "b", score: 0.8 },
				],
			},
		]);
		expect(fused[0].id).toBe("b");
	});
});

describe("topKByCosine", () => {
	test("returns most similar normalized vectors first", () => {
		const matrix = new Float32Array([1, 0, 0, 1, Math.SQRT1_2, Math.SQRT1_2]);
		const res = topKByCosine(new Float32Array([1, 0]), ["x", "y", "xy"], matrix, 2, 2);
		expect(res.map((r) => r.id)).toEqual(["x", "xy"]);
	});
});

describe("SearchIndex", () => {
	const index = new SearchIndex([
		{
			id: "1",
			name: "Silent Keyboard",
			brand: "A",
			category: "Computing",
			description: "quiet typing",
			tags: ["keyboard"],
		},
		{
			id: "2",
			name: "Desk Lamp",
			brand: "B",
			category: "Home Office",
			description: "warm light",
			tags: ["desk-lamp"],
		},
	]);

	test("hybrid falls back gracefully with keyword hits and a category filter", () => {
		expect(index.keyword("keyboard", { limit: 5 }).map((r) => r.id)).toEqual(["1"]);
		expect(index.keyword("keyboard", { limit: 5, category: "Home Office" })).toEqual([]);
		expect(index.semantic(new Float32Array([1]), { limit: 5 })).toEqual([]); // no vectors yet
	});

	test("hybrid fuses keyword and semantic candidates", () => {
		index.setVectors(
			new Map([
				["1", new Float32Array([1, 0])],
				["2", new Float32Array([0, 1])],
			]),
		);
		// Keyword matches only the keyboard; the query vector points at the lamp
		const res = index.hybrid("keyboard", new Float32Array([0, 1]), { limit: 5 });
		expect(res.map((r) => r.id).sort()).toEqual(["1", "2"]);
	});
});

describe("metrics", () => {
	const grades = new Map([
		["a", 2],
		["b", 1],
	]);

	test("perfect ranking scores 1", () => {
		expect(ndcgAtK(["a", "b"], grades, 10)).toBeCloseTo(1);
		expect(mrrAtK(["a", "b"], grades, 10)).toBe(1);
		expect(precisionAtK(["a", "b"], grades, 10)).toBe(1);
	});

	test("relevant item at rank 2 halves MRR", () => {
		expect(mrrAtK(["x", "a"], grades, 10)).toBe(0.5);
		expect(ndcgAtK(["x", "a"], grades, 10)).toBeLessThan(1);
	});

	test("no relevant results scores 0", () => {
		expect(ndcgAtK(["x", "y"], grades, 10)).toBe(0);
	});
});
