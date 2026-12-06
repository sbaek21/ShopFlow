# Recommendation evaluation (bought together)

- Orders: 863 synthetic (train 690, test 173; 70 multi-item test orders)
- Metric: HitRate@5, plus coverage (share of queries with at least one recommendation)

| Method | HitRate@5 | Coverage |
|---|---|---|
| Global best-sellers | 0.168 | 1.000 |
| Best-sellers in same category | 0.366 | 1.000 |
| Co-occurrence (raw count) | 0.149 | 0.789 |
| Co-occurrence (cosine) | 0.106 | 0.789 |
| Co-occurrence (cosine + shrinkage, support ≥ 2) | 0.062 | 0.286 |
| Shipped: cosine + shrinkage, category fallback | 0.373 | 1.000 |
