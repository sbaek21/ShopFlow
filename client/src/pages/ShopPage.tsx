import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import api, { errorMessage } from "../api/client";
import ProductCard from "../components/ProductCard";
import { Button, Empty, ErrorBox, Spinner } from "../components/ui";
import { track } from "../lib/track";
import type { Product, SearchMode, SearchResponse } from "../lib/types";

const MODES: { value: SearchMode; label: string; hint: string }[] = [
	{ value: "hybrid", label: "Hybrid", hint: "BM25 + embeddings, fused with Reciprocal Rank Fusion" },
	{ value: "keyword", label: "Keyword", hint: "BM25 with typo correction" },
	{ value: "semantic", label: "Semantic", hint: "Sentence-embedding similarity (MiniLM)" },
];

const SORTS = [
	{ value: "popular", label: "Most popular" },
	{ value: "price_asc", label: "Price: low to high" },
	{ value: "price_desc", label: "Price: high to low" },
	{ value: "name", label: "Name" },
];

function SearchResults({ q }: { q: string }) {
	const [params, setParams] = useSearchParams();
	const mode = (params.get("mode") as SearchMode | null) ?? "hybrid";
	const [data, setData] = useState<SearchResponse | null>(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(true);

	const run = useCallback(async () => {
		setLoading(true);
		setError("");
		try {
			const res = await api.get<SearchResponse>("/search", { params: { q, mode, limit: 24 } });
			setData(res.data);
		} catch (err) {
			setError(errorMessage(err, "Search failed"));
		} finally {
			setLoading(false);
		}
	}, [q, mode]);

	useEffect(() => {
		void run();
	}, [run]);

	return (
		<section>
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h1 className="text-xl font-semibold">Results for “{q}”</h1>
					{data && !loading && (
						<p className="mt-1 text-xs text-slate-500">
							{data.results.length} results · {data.modeUsed} retrieval · {data.latencyMs} ms
							{data.modeUsed !== data.modeRequested && (
								<span className="ml-1 text-amber-600">
									(semantic model not ready, showing keyword results)
								</span>
							)}
							{data.correctedTerms.length > 0 && (
								<span className="ml-1">· matched “{data.correctedTerms.join(", ")}”</span>
							)}
						</p>
					)}
				</div>
				<div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm" role="group" aria-label="Retrieval mode">
					{MODES.map((m) => (
						<button
							key={m.value}
							type="button"
							title={m.hint}
							onClick={() => {
								params.set("mode", m.value);
								setParams(params, { replace: true });
							}}
							className={`rounded-md px-3 py-1 ${mode === m.value ? "bg-brand-600 text-white" : "text-slate-600 hover:text-ink"}`}
						>
							{m.label}
						</button>
					))}
				</div>
			</div>

			<div className="mt-5">
				{loading && <Spinner label="Searching…" />}
				{error && <ErrorBox message={error} onRetry={() => void run()} />}
				{data && !loading && data.results.length === 0 && (
					<Empty title="No products matched">Try different words, or switch to Hybrid or Semantic mode.</Empty>
				)}
				{data && !loading && data.results.length > 0 && (
					<div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
						{data.results.map((p, i) => (
							<ProductCard
								key={p.id}
								product={p}
								source="search"
								onOpen={() => track({ type: "search_click", productId: p.id, query: q, props: { position: i + 1, mode: data.modeUsed } })}
							/>
						))}
					</div>
				)}
			</div>
		</section>
	);
}

function Browse() {
	const [params, setParams] = useSearchParams();
	const category = params.get("category") ?? "";
	const sort = params.get("sort") ?? "popular";
	const [categories, setCategories] = useState<{ category: string; count: number }[]>([]);
	const [products, setProducts] = useState<Product[]>([]);
	const [total, setTotal] = useState(0);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	useEffect(() => {
		api.get("/products/categories")
			.then((r) => setCategories(r.data))
			.catch(() => undefined);
	}, []);

	const load = useCallback(
		async (offset: number) => {
			setLoading(true);
			setError("");
			try {
				const res = await api.get<{ products: Product[]; total: number }>("/products", {
					params: { category: category || undefined, sort, limit: 24, offset },
				});
				setProducts((prev) => (offset === 0 ? res.data.products : [...prev, ...res.data.products]));
				setTotal(res.data.total);
			} catch (err) {
				setError(errorMessage(err, "Failed to load products"));
			} finally {
				setLoading(false);
			}
		},
		[category, sort],
	);

	useEffect(() => {
		void load(0);
	}, [load]);

	const setParam = (key: string, value: string) => {
		if (value) {
			params.set(key, value);
		} else {
			params.delete(key);
		}
		setParams(params);
	};

	return (
		<section>
			<div className="rounded-2xl bg-gradient-to-r from-brand-600 to-indigo-600 px-6 py-8 text-white">
				<h1 className="text-2xl font-semibold">Find what you mean, not just what you type</h1>
				<p className="mt-2 max-w-2xl text-sm text-blue-100">
					Search understands intent (“help my back while I work”), fixes typos (“wirless mouse”) and, with the
					multilingual model, Korean queries. Every result page shows which retriever answered.
				</p>
			</div>

			<div className="mt-6 flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap gap-2">
					{[{ category: "", count: 0 }, ...categories].map((c) => (
						<button
							key={c.category || "all"}
							type="button"
							onClick={() => setParam("category", c.category)}
							className={`rounded-full border px-3 py-1 text-sm ${
								category === c.category ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-600"
							}`}
						>
							{c.category || "All"}
							{c.count > 0 && <span className="ml-1 text-xs text-slate-400">{c.count}</span>}
						</button>
					))}
				</div>
				<select
					value={sort}
					onChange={(e) => setParam("sort", e.target.value)}
					className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
					aria-label="Sort products"
				>
					{SORTS.map((s) => (
						<option key={s.value} value={s.value}>
							{s.label}
						</option>
					))}
				</select>
			</div>

			<div className="mt-5">
				{error && <ErrorBox message={error} onRetry={() => void load(0)} />}
				<div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
					{products.map((p) => (
						<ProductCard key={p.id} product={p} source="browse" />
					))}
				</div>
				{loading && <Spinner />}
				{!loading && products.length < total && (
					<div className="mt-6 text-center">
						<Button variant="secondary" onClick={() => void load(products.length)}>
							Load more ({total - products.length} left)
						</Button>
					</div>
				)}
			</div>
		</section>
	);
}

export default function ShopPage() {
	const [params] = useSearchParams();
	const q = params.get("q")?.trim();

	return q ? <SearchResults key={q} q={q} /> : <Browse />;
}
