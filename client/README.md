# ShopFlow client

React 19 + Vite + Tailwind v4 + Zustand. See the [root README](../README.md) for the full project.

```bash
npm install
VITE_API_URL=http://localhost:3000 npm run dev
```

- `src/pages/` — Shop (browse + search), Product (detail + recommendations), Cart, Orders, Admin (analytics + order management)
- `src/lib/track.ts` — batched interaction events sent to `POST /events`
- `src/lib/session.ts` — anonymous analytics session id (renewed after 30 minutes idle)
- `src/store/cartStore.ts` — persisted cart; one `Idempotency-Key` per checkout attempt
