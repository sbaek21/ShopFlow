# Evaluation

## Search

`npm run eval:search` builds the index in memory from the deterministic catalog and scores every mode. No database needed.

Relevance labels come from each product's `type` and `attrs` (grade 2 = exactly what was asked, grade 1 = right kind of product), so they are reproducible rather than hand-picked ids.

Results with `Xenova/all-MiniLM-L6-v2` (nDCG@10; full report with MRR and P@10 in [`eval/results/`](../eval/results/)):

| Slice | n | Keyword (BM25) | Semantic | Hybrid (RRF) |
|---|---|---|---|---|
| **all** | 74 | 0.800 | 0.816 | **0.824** |
| exact | 20 | 0.981 | 0.948 | **0.983** |
| attribute | 15 | 0.951 | 0.957 | **0.962** |
| paraphrase | 25 | 0.772 | **0.857** | 0.833 |
| typo | 6 | **1.000** | 0.931 | 0.999 |
| korean | 8 | 0.000 | 0.006 | 0.006 |

What the numbers say:

- **Hybrid is best overall** because each retriever covers the other's weak spot: it keeps BM25's precision on exact names and typos (where pure semantic drops to 0.948 / 0.931) while gaining most of the semantic lift on paraphrased intent.
- **On paraphrase, semantic alone still beats hybrid (0.857 vs 0.833).** RRF weights both lists equally, so BM25's lexical false positives leak into the fused ranking. Weighted RRF or query-type-dependent weights is the next experiment.
- **Korean is ~0 for every mode** with this English-only model. Compare with the multilingual model:

```bash
npm run eval:search -- --model Xenova/paraphrase-multilingual-MiniLM-L12-v2
```

**Failure analysis:** for *"record a podcast at home"*, BM25 ranks smart plugs first because their descriptions mention *"someone is home"* (nDCG 0.000). Embeddings move the results to the right neighborhood (webcams with built-in microphones) but still miss dedicated microphones (hybrid nDCG 0.140), which shows the limit of a small general-purpose model on short product text.

**Limitations (stated up front):** the catalog, its descriptions and the queries were written by the same author, so paraphrase scores are likely optimistic compared with real user queries. The harness is the point: it makes ranking changes measurable and catches regressions.

## Recommendations

`npm run eval:recs`: oldest 80% of synthetic orders train, newest 20% test; for each item in a multi-item test order, a hit means another item of that order appears in the top 5.

| Method | HitRate@5 | Coverage |
|---|---|---|
| Global best-sellers | 0.168 | 1.000 |
| Best-sellers in same category | 0.366 | 1.000 |
| Co-occurrence (cosine + shrinkage, support ≥ 2) | 0.062 | 0.286 |
| **Shipped: co-occurrence + category fallback** | **0.373** | 1.000 |

With ~700 training orders over ~500 products, co-occurrence alone covers only 29% of items, so most of the hit rate comes from the fallback. This is the cold-start problem in numbers, and the reason the shipped recommender blends both. The test set is small (70 multi-item orders), so differences of a few points are noise.

