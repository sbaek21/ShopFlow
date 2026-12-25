# API reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/products` | – | Catalog with `category`, `minPrice`, `maxPrice`, `inStock`, `sort` (`popular`, `price_asc`, …), pagination |
| GET | `/products/categories` | – | Categories with product counts |
| GET | `/products/:id` | – | Product detail |
| GET | `/products/:id/recommendations` | – | `boughtTogether`, `alsoViewed`, `similar` |
| GET | `/search?q=&mode=` | – | `hybrid` (default), `keyword` or `semantic`; returns `modeUsed`, `correctedTerms`, `latencyMs` |
| GET | `/search/status` | – | Index size, semantic model state |
| POST | `/search/reindex` | admin | Rebuild the index after catalog changes |
| POST | `/events` | – | Batch of client interaction events (rate limited) |
| POST | `/auth/register`, `/auth/login` | – | Bcrypt-hashed passwords, 1-hour JWT with role |
| POST | `/orders` | user | Atomic stock decrement; optional `Idempotency-Key` header |
| GET | `/orders/me` | user | My orders |
| POST | `/orders/:id/cancel` | owner | Restores stock transactionally |
| GET | `/orders` | admin | All orders, filter by status |
| PATCH | `/orders/:id/status` | admin | State-machine transitions |
| GET | `/analytics/overview?days=` | admin | Dashboard metrics |
| POST | `/analytics/rollup` | admin | Recompute rollups for a date range |

Errors use one shape: `{ "error": "CODE", "message": "..." }`; validation errors (zod) return `400 VALIDATION_ERROR` with details.

