# ShopFlow

[![CI](https://github.com/sbaek21/ShopFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/sbaek21/ShopFlow/actions/workflows/ci.yml)

A full-stack commerce app with **hybrid product search**, **event analytics**, and an **order service that stays correct under concurrent checkouts**. Built with TypeScript, React, Express, and PostgreSQL.

**[Live demo](https://shopflow-opal.vercel.app)** · one-click shopper and admin logins on the login page. The API runs on a free tier, so the first request may take a few seconds.

<!-- TODO: add docs/images/search.gif, then remove this comment wrapper
![Searching for "help my back while I work" in keyword and hybrid mode](docs/images/search.gif)
-->

## Results

- **No overselling:** when 10 buyers order the last item at the same time, exactly one succeeds.
- **No duplicate orders:** the same checkout request sent 5 times concurrently creates one order and decrements stock once.
- **Measured search quality:** hybrid search scores 0.824 nDCG@10 on 74 labeled queries, compared with 0.800 for keyword search.

The order guarantees are tested against a real PostgreSQL database in CI. Products, shoppers, and analytics traffic are synthetic.

## Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite (Vercel)"]
    UI[Shop / Search / Cart / Admin]
    T[Event tracker]
  end

  subgraph API["Express + TypeScript (Railway)"]
    S[Search<br/>BM25 + MiniLM + RRF]
    O[Orders<br/>transactions]
    R[Recommendations]
    A[Analytics]
    E[Events]
    J[Rollup job<br/>every 15 min]
  end

  DB[(PostgreSQL)]

  UI --> S & O & R & A
  T --> E
  S & O & R & A & E --> DB
  J --> DB
```

## Problems and solutions

### 1. Two buyers could buy the last item

**Problem.** Checking stock and then decrementing it leaves a gap where concurrent orders can all pass the check. Concurrent cancellations had the same flaw and could restore stock more than once.

**Solution.** Stock is checked and decremented in a single conditional `UPDATE`, inside the order transaction. PostgreSQL re-checks the condition under the row lock, so only one buyer can take the last unit. Cancellations use the same pattern on the order status. Products are updated in a consistent order so that multi-item orders cannot deadlock each other.

**Evidence.** [PR #1](https://github.com/sbaek21/ShopFlow/pull/1) first adds tests that reproduce both races, then fixes them. See [`order.concurrency.test.ts`](tests/order.concurrency.test.ts).

### 2. Retried checkouts could create duplicate orders

**Problem.** A double click or a network retry can send the same checkout more than once.

**Solution.** Each checkout can carry an `Idempotency-Key`, backed by a unique `(userId, key)` index. If two retries race, the losing transaction rolls back, including its stock change, and returns the original order.

**Evidence.** See the idempotency test in [`order.api.test.ts`](tests/order.api.test.ts).

### 3. Keyword search misses what shoppers mean

**Problem.** Keyword search works for product names but struggles with queries that describe a need, such as "help my back while I work".

**Solution.** Hybrid search combines field-weighted BM25 with sentence embeddings (`all-MiniLM-L6-v2`) using Reciprocal Rank Fusion. Typos are corrected by edit distance. If the embedding model is unavailable, search falls back to keywords and the response says so.

**Evidence.** nDCG@10 by query type:

| Query type | Queries | Keyword | Semantic | Hybrid |
|---|---|---|---|---|
| **All** | 74 | 0.800 | 0.816 | **0.824** |
| Exact name | 20 | 0.981 | 0.948 | **0.983** |
| Attribute | 15 | 0.951 | 0.957 | **0.962** |
| Paraphrase | 25 | 0.772 | **0.857** | 0.833 |
| Typo | 6 | **1.000** | 0.931 | 0.999 |
| Korean | 8 | 0.000 | 0.006 | 0.006 |

Reproduce with `npm run eval:search`. The [evaluation notes](docs/evaluation.md) cover the method, failure cases, and recommendations.

<!-- TODO: add docs/images/typo.png, then remove this comment wrapper
![Searching for "wirless mouse" matches "wireless"](docs/images/typo.png)
-->

## Analytics and recommendations

- **Event pipeline:** searches, clicks, product views, cart additions, and orders are stored as events. An idempotent job turns them into daily statistics, so any day can be safely re-run.
- **Admin dashboard:** conversion funnel, daily revenue, click-through rate by query and search mode, and searches that returned nothing.
- **Recommendations:** bought together, also viewed, and similar items, with popular items from the same category as a fallback when there is too little data.

<!-- TODO: add docs/images/analytics.png and docs/images/recommendations.png, then remove this comment wrapper
![Admin analytics dashboard](docs/images/analytics.png)
![Product page recommendations](docs/images/recommendations.png)
-->

## Design decisions

| Decision | Reason |
|---|---|
| Conditional `UPDATE` for stock | One statement checks and changes stock, with no gap between the two |
| Prisma for orders and auth, raw SQL for analytics and search | Typed models and transactions for writes; clearer aggregations for reads |
| Embeddings run inside the Node API | No separate Python service to deploy; the API peaks at about 210 MB with the model loaded |
| In-memory vector search | Enough for about 500 products; pgvector is the next step for a larger catalog |

## Limitations

- **The evaluation data is self-written.** I wrote both the catalog and the queries, so scores on real user queries would likely be lower. The evaluation is most useful for comparing ranking changes.
- **Hybrid is not always best.** Semantic search alone does better on paraphrases, because equal weighting lets irrelevant keyword matches through. Weighting by query type is the next experiment.
- **Some queries still fail.** "Something to keep my coffee hot all day" returns coffee makers before insulated mugs.
- **Korean is not supported** by the current English-only model.

## Run locally

Requires Node.js 20+ and Docker.

```bash
git clone https://github.com/sbaek21/ShopFlow
cd ShopFlow
npm install
docker compose up -d
cp .env.example .env        # then set JWT_SECRET
npx prisma migrate deploy
npm run seed
npm run dev                 # API on http://localhost:3000
```

In a second terminal:

```bash
cd client
npm install
npm run dev                 # app on http://localhost:5173
```

More: [setup, tests, and deployment](docs/setup.md) · [API reference](docs/api.md) · [evaluation](docs/evaluation.md)

## Acknowledgments

The initial TypeScript, ESLint, Jest, and CI setup is based on Codely's [TypeScript Basic Skeleton](https://github.com/CodelyTV/typescript-basic-skeleton).