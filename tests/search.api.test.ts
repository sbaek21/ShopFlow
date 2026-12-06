import { afterAll, beforeAll, beforeEach, describe, expect, jest, test } from "@jest/globals";
import express from "express";
import request from "supertest";

import { seedCatalog } from "../prisma/seed";
import { pool } from "../src/config/db";
import { errorHandler } from "../src/lib/errors";
import type { Embedder } from "../src/modules/search/embedder";
import searchRouter from "../src/modules/search/search.routes";
import { initSearch, resetSearchState, setEmbedderFactory } from "../src/modules/search/search.service";
import { tokenize } from "../src/modules/search/text";

jest.setTimeout(30000);

// Router-level app so these tests don't need the Prisma client
const app = express();
app.use("/search", searchRouter);
app.use(errorHandler);

/** Deterministic stand-in for a sentence model: hashed bag-of-words, L2-normalized. */
const fakeEmbedder: Embedder = {
	model: "test/hashed-bow",
	dim: 64,
	embed: async (texts) =>
		texts.map((t) => {
			const v = new Float32Array(64);
			for (const tok of tokenize(t)) {
				let h = 0;
				for (const ch of tok) {
					h = (h * 31 + ch.charCodeAt(0)) >>> 0;
				}
				v[h % 64] += 1;
			}
			const norm = Math.hypot(...v) || 1;

			return v.map((x) => x / norm);
		}),
};

beforeAll(async () => {
	await seedCatalog(pool);
	await pool.query(`DELETE FROM "ProductEmbedding" WHERE model = $1`, [fakeEmbedder.model]);
});

beforeEach(() => {
	resetSearchState();
	delete process.env.SEMANTIC_SEARCH;
});

afterAll(async () => {
	await pool.end();
});

describe("GET /search", () => {
	test("hybrid search embeds the catalog once, persists vectors, and returns ranked products", async () => {
		setEmbedderFactory(async () => fakeEmbedder);
		await initSearch();

		const stored = await pool.query(`SELECT COUNT(*)::int AS n FROM "ProductEmbedding" WHERE model = $1`, [
			fakeEmbedder.model,
		]);
		expect(stored.rows[0].n).toBeGreaterThan(400);

		const res = await request(app).get("/search").query({ q: "wireless mouse", mode: "hybrid", limit: 5 });
		expect(res.status).toBe(200);
		expect(res.body.modeUsed).toBe("hybrid");
		expect(res.body.results).toHaveLength(5);
		expect(res.body.results[0].name.toLowerCase()).toContain("mouse");
	});

	test("typos are corrected and reported", async () => {
		process.env.SEMANTIC_SEARCH = "off";
		const res = await request(app).get("/search").query({ q: "wirless mouse", mode: "keyword" });
		expect(res.body.correctedTerms).toContain("wireless");
		expect(res.body.results[0].name.toLowerCase()).toContain("mouse");
	});

	test("falls back to keyword when the embedding model fails to load", async () => {
		setEmbedderFactory(async () => {
			throw new Error("model download blocked");
		});
		await initSearch();

		const res = await request(app).get("/search").query({ q: "desk lamp", mode: "hybrid" });
		expect(res.status).toBe(200);
		expect(res.body.modeRequested).toBe("hybrid");
		expect(res.body.modeUsed).toBe("keyword");
		expect(res.body.results.length).toBeGreaterThan(0);

		const status = await request(app).get("/search/status");
		expect(status.body.semantic).toBe("failed");
	});

	test("category and in-stock filters apply", async () => {
		process.env.SEMANTIC_SEARCH = "off";
		const res = await request(app)
			.get("/search")
			.query({ q: "wireless", mode: "keyword", category: "Audio", inStock: "true", limit: 10 });
		expect(res.body.results.length).toBeGreaterThan(0);
		for (const p of res.body.results) {
			expect(p.category).toBe("Audio");
			expect(p.stock).toBeGreaterThan(0);
		}
	});

	test("empty query → 400", async () => {
		const res = await request(app).get("/search").query({ q: "  " });
		expect(res.status).toBe(400);
	});
});
