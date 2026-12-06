# ShopFlow

A full-stack commerce demo that goes past CRUD: **hybrid product search with an offline evaluation harness**, an **event pipeline with daily rollups and an analytics dashboard**, **recommendations**, and an order service built for **correctness under concurrency**.

- **Live demo:** https://shopflow-opal.vercel.app (one-click shopper and admin demo logins on the login page)
- **API:** https://typescript-orders-production.up.railway.app (free tier, so the first request may take a few seconds while the server wakes up)

| Account | Email | Password |
|---|---|---|
| Shopper | `demo@shopflow.dev` | `demo1234` |
| Admin (analytics + order management) | `admin@shopflow.dev` | `admin1234` |

> Products, shoppers and analytics traffic are **synthetic** (generated deterministically by `prisma/catalog.ts` and `prisma/synthetic.ts`).

---

## Highlights

**Search (AI/IR)**
- **Hybrid retrieval:** field-weighted BM25 + sentence embeddings (`all-MiniLM-L6-v2`, int8 ONNX, run in Node with transformers.js), fused with **Reciprocal Rank Fusion**
- **Typo tolerance:** unknown query terms are corrected to the nearest indexed term by edit distance (`wirless mouse` → `wireless`)
- **Offline evaluation:** 74 labeled queries in 5 slices (exact, attribute, paraphrase, typo, Korean), scored with nDCG@10, MRR and P@10 (`npm run eval:search`)
- **Graceful degradation:** keyword search is ready in milliseconds at startup; if the model can't load, `hybrid` requests fall back to `keyword` and the response says so
- **Incremental embedding:** vectors are stored per (product, model) with a text hash, so restarts only re-embed products whose text changed

**Data**
- **Event tracking:** `search`, `search_click` (with rank), `product_view` (with source), `add_to_cart`, `order_placed`, `order_cancelled`
- **Daily rollups:** an idempotent job (delete + insert per day in one transaction) builds product and search stats; safe to re-run and backfill
- **Admin analytics:** KPIs, session funnel, daily revenue, top products with view→cart rate, top queries with CTR, **zero-result queries** (unmet demand), and CTR by retrieval mode (the online counterpart of the offline eval)

**Recommendations**
- **Bought together:** item co-occurrence with cosine normalization and shrinkage for low support
- **Also viewed:** same-session co-views
- **Similar items:** embedding nearest neighbors, falling back to category best-sellers on cold start
- Offline HitRate@5 evaluation with a time-based split (`npm run eval:recs`)

**Orders (correctness)**
- **No overselling:** stock is checked and decremented in one conditional `UPDATE`; concurrent buyers of the last unit → exactly one succeeds
- **No double cancels:** status transitions are conditional updates against a state machine
- **Idempotent checkout:** `Idempotency-Key` + a unique `(userId, key)` index; concurrent retries return the same order and decrement stock once
- **Roles:** only admins can move orders through `CONFIRMED → SHIPPED → DELIVERED`
- All of the above are covered by tests that run against real Postgres in CI

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite (Vercel)"]
    UI[Shop / Search / Cart / Admin]
    T[Event tracker<br/>batched, keepalive]
  end

  subgraph API["Express + TypeScript (Railway)"]
    S[Search service<br/>BM25 + MiniLM + RRF]
    O[Order service<br/>Prisma transactions]
    E[Events API]
    R[Recommendations]
    A[Analytics API]
    J[Rollup job<br/>every 15 min]
  end

  DB[(PostgreSQL)]

  UI -- REST --> S & O & R & A
  T -- POST /events --> E
  S -- search events --> DB
  O -- order events --> DB
  E --> DB
  J -- Event + Order → Daily*Stat --> DB
  A --> DB
  R --> DB
  S <-- vectors --> DB
```

| Layer | Choice | Why |
|---|---|---|
| Writes that need transactions (orders, auth) | Prisma | Typed models, migrations, interactive transactions |
| Read-heavy modules (catalog, search, events, analytics, recs) | Raw SQL via `pg` | Aggregations, `FILTER`, CTEs and window-style queries are clearer in SQL |
| Embeddings | transformers.js (ONNX Runtime, CPU) | No separate Python service; with the ~23 MB quantized model loaded, the API peaks at ~210 MB in a 512 MB Railway container |
| Vector search | In-memory cosine over a `Float32Array` | ~500 products × 384 dims is microseconds; pgvector is the next step at larger scale |

---

## Search evaluation

`npm run eval:search` builds the index in memory from the deterministic catalog and scores every mode. No database needed.

Relevance labels come from each product's `type` and `attrs` (grade 2 = exactly what was asked, grade 1 = right kind of product), so they are reproducible rather than hand-picked ids.

Results with `Xenova/all-MiniLM-L6-v2` (nDCG@10; full report with MRR and P@10 in [`eval/results/`](eval/results/)):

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

## Recommendation evaluation

`npm run eval:recs`: oldest 80% of synthetic orders train, newest 20% test; for each item in a multi-item test order, a hit means another item of that order appears in the top 5.

| Method | HitRate@5 | Coverage |
|---|---|---|
| Global best-sellers | 0.168 | 1.000 |
| Best-sellers in same category | 0.366 | 1.000 |
| Co-occurrence (cosine + shrinkage, support ≥ 2) | 0.062 | 0.286 |
| **Shipped: co-occurrence + category fallback** | **0.373** | 1.000 |

With ~700 training orders over ~500 products, co-occurrence alone covers only 29% of items, so most of the hit rate comes from the fallback. This is the cold-start problem in numbers, and the reason the shipped recommender blends both. The test set is small (70 multi-item orders), so differences of a few points are noise.

---

## API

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

---

## Repository structure

```
src/
  modules/
    auth/              register, login, JWT with role
    order/             transactions, state machine, idempotency
    product/           catalog queries
    search/            text.ts (tokenizer, edit distance), bm25.ts, embedder.ts,
                       ranking.ts (RRF, cosine), metrics.ts, search.index.ts, search.service.ts
    events/            event ingestion + server-side tracking
    analytics/         rollup.ts (daily job), analytics.service.ts (dashboard queries)
    recommendations/   bought together, also viewed, similar
  lib/                 AppError + error handler, session id
prisma/
  schema.prisma, migrations/
  catalog.ts           deterministic ~500-product catalog
  synthetic.ts         persona-based shopper traffic
  seed.ts              catalog, demo accounts, synthetic traffic, rollups
eval/
  queries.ts           74 labeled queries
  eval-search.ts       keyword vs semantic vs hybrid
  eval-recs.ts         recommendation HitRate@5
  results/             generated reports
tests/                 concurrency, API, search, analytics (real Postgres)
client/                React + Vite + Tailwind
```

---

## Local setup

**Prerequisites:** Node.js 20+, Docker

```bash
git clone https://github.com/sbaek21/typescript-orders
cd typescript-orders
npm install                       # .npmrc skips ONNX Runtime's optional CUDA download

docker compose up -d              # PostgreSQL on :5432
cp .env.example .env              # then edit JWT_SECRET
npx prisma migrate deploy
npm run seed                      # catalog, demo accounts, synthetic traffic (~15s)

npm run dev                       # API on :3000; the search index builds in the background

cd client && npm install && npm run dev   # http://localhost:5173
```

Other commands:

```bash
docker exec typescript-orders-db createdb -U app app_test                            # once: separate test DB
DATABASE_URL=postgresql://app:app_pw@localhost:5432/app_test npx prisma migrate deploy
DATABASE_URL=postgresql://app:app_pw@localhost:5432/app_test npm test                # tests delete orders, so never point at app_db
npm run eval:search               # search evaluation (downloads MiniLM once, ~23 MB)
npm run eval:recs                 # recommendation evaluation (in memory)
npm run seed -- --no-synthetic    # catalog + demo accounts only
```

### Environment variables

| Variable | Where | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | API | – | PostgreSQL connection string |
| `JWT_SECRET` | API | – | Required |
| `CLIENT_URL` | API | `http://localhost:5173` | Allowed CORS origins, comma-separated |
| `EMBEDDING_MODEL` | API | `Xenova/all-MiniLM-L6-v2` | Any transformers.js feature-extraction model |
| `SEMANTIC_SEARCH` | API | `on` | `off` serves keyword search only |
| `MODEL_CACHE_DIR` | API | `.cache/models` | Where downloaded models are cached |
| `VITE_API_URL` | Client (build time) | `http://localhost:3000` | **Must be set in Vercel**, then redeploy |

---

## Deployment

- **Frontend (Vercel):** root directory `client`, env `VITE_API_URL=https://typescript-orders-production.up.railway.app`. Vite inlines env vars at build time, so redeploy after changing it.
- **API + PostgreSQL (Railway):** `railway.json` builds with `tsc`, runs `prisma migrate deploy` as a pre-deploy step, and health-checks `/health`. Set `CLIENT_URL=https://shopflow-opal.vercel.app`. Seed once from your machine with the Postgres service's public URL: `DATABASE_URL="<DATABASE_PUBLIC_URL>" npm run seed` (the internal `DATABASE_URL` only resolves inside Railway).
- On Railway's free plan, services sleep when idle; the client shows a "waking up the server" banner instead of failing silently.
