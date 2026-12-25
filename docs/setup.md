# Setup and deployment

For the quick start, see the [README](../README.md#run-locally).

## Tests and other commands

```bash
docker exec typescript-orders-db createdb -U app app_test                            # once: separate test DB
DATABASE_URL=postgresql://app:app_pw@localhost:5432/app_test npx prisma migrate deploy
DATABASE_URL=postgresql://app:app_pw@localhost:5432/app_test npm test                # tests delete orders, so never point at app_db
npm run eval:search               # search evaluation (downloads MiniLM once, ~23 MB)
npm run eval:recs                 # recommendation evaluation (in memory)
npm run seed -- --no-synthetic    # catalog + demo accounts only
```

## Environment variables

| Variable | Where | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | API | – | PostgreSQL connection string |
| `JWT_SECRET` | API | – | Required |
| `CLIENT_URL` | API | `http://localhost:5173` | Allowed CORS origins, comma-separated |
| `EMBEDDING_MODEL` | API | `Xenova/all-MiniLM-L6-v2` | Any transformers.js feature-extraction model |
| `SEMANTIC_SEARCH` | API | `on` | `off` serves keyword search only |
| `MODEL_CACHE_DIR` | API | `.cache/models` | Where downloaded models are cached |
| `VITE_API_URL` | Client (build time) | `http://localhost:3000` | **Must be set in Vercel**, then redeploy |

## Deployment

- **Frontend (Vercel):** root directory `client`, env `VITE_API_URL=https://typescript-orders-production.up.railway.app`. Vite inlines env vars at build time, so redeploy after changing it.
- **API + PostgreSQL (Railway):** `railway.json` builds with `tsc`, runs `prisma migrate deploy` as a pre-deploy step, and health-checks `/health`. Set `CLIENT_URL=https://shopflow-opal.vercel.app`. Seed once from your machine with the Postgres service's public URL: `DATABASE_URL="<DATABASE_PUBLIC_URL>" npm run seed` (the internal `DATABASE_URL` only resolves inside Railway).
- On Railway's free plan, services sleep when idle; the client shows a "waking up the server" banner instead of failing silently.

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

