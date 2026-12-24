# @swistory/shared

## Overview

The provider boundary for the whole monorepo. Holds the Drizzle schema, the database client, and one interface plus one implementation per external service (auth, storage, queues, payments, AI brain, image, reviewer, TTS). Switching a vendor must be a config change inside this package, never a rewrite in app code.

## Stack

TypeScript library, `"type": "module"`, source exported directly through `package.json` `exports` (no build). Drizzle ORM 0.45 + `postgres`, `@supabase/supabase-js` (Realtime only), `@anthropic-ai/sdk`, `@google-cloud/aiplatform`, AWS S3 SDK (R2), `@upstash/qstash`, `@upstash/redis`, `@upstash/ratelimit`, Zod 4. Extends `@swistory/config-typescript/library.json`.

## Key files

| File | Owns |
|---|---|
| `lib/db/index.ts` | The only Postgres entry: Drizzle over `postgres` with `prepare: false` and `casing: 'snake_case'`; `supabaseRealtime()` for Realtime subscriptions only |
| `lib/db/schema/index.ts` | Barrel that drizzle-kit reads; add every new table file here |
| `lib/db/schema/*.ts` | `users`, `stories`, `story_pages`, `story_characters`, `api_costs`, `subscriptions`, `usage`; enums `content_rating`, `story_status`, `subscription_tier`, `subscription_status` |
| `lib/db/migrations/` | drizzle-kit output; never hand edit |
| `lib/auth/{server,client}.ts` | The only files allowed to import `@clerk/nextjs` (Phase 1F wires them) |
| `lib/ai/{brain,image,reviewer,tts}/` | `interface.ts` plus one impl each: Claude Sonnet 4, Imagen 3, Claude Vision; TTS is Phase 3 interface only |
| `lib/storage/r2.ts` | R2 upload, remove, presigned PUT; the only S3 SDK import |
| `lib/queues/qstash.ts` | `enqueue()` and `verifyQstashSignature()`; the only QStash SDK import |
| `lib/payments/paymongo.ts` | `PayMongoProvider` and `priceIdForTier()` mapping tiers to `PAYMONGO_PRICE_*` env vars |
| `lib/cost-tracking/log.ts` | `logCost()` and `totalCostForStory()`; the single source of truth for the $0.80 per story ceiling (DoD #8) |
| `types/content-rating.ts` | `K`, `T`, `M` ratings and `requiresVisionReview()` (K only, Decision 2026-05-10.04c) |
| `types/subscription.ts` | `TIER_LIMITS`, overage grace (10%) and price per page |

## Commands

```bash
npm run typecheck --workspace @swistory/shared
npm run db:generate && npm run db:migrate    # from repo root; reads this package's schema barrel
```

## Conventions

- One `interface.ts` per provider family; implementations receive their API key through the constructor with the env var as default. Callers inject the implementation, never import the SDK.
- Add a subpath to `package.json` `exports` whenever you add a module that apps should reach. Nothing is reachable without an export entry.
- Schema columns are camelCase in TypeScript and snake_case in Postgres through the `casing` option; do not write snake_case keys in Drizzle code.
- Every Claude, Imagen, and Vision call must `logCost()` so `api_costs` sums match `stories.generation_cost`.
- `ContentReviewer.reviewImage` is guarded by `requiresVisionReview()`; T and M skip the vision pass in Phase 1.

## Gotchas

- `story_pages.regeneration_count integer not null default 0` is locked by Decision 2026-05-10.04a. Do not add a `metadata` jsonb column to `story_pages`.
- Never add `parent_accounts`, `child_profiles`, or `kids_subscriptions` tables. `stories.kids_approved` exists but Phase 1 always writes `false`.
- `prepare: false` is required because the Supabase pooler runs in transaction mode. Removing it breaks at runtime, not at typecheck.
- `supabaseRealtime()` must never be used for reads or writes. Drizzle only.
- BYOK keys in `subscriptions` are stored encrypted with pgcrypto using `BYOK_ENCRYPTION_KEY` and decrypted only at call time. Never log them.
- `lib/db/index.ts` throws at import when `DATABASE_URL` is missing, so importing it in a test or script needs the env set first.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
