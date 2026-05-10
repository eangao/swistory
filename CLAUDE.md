# swiStory — Repo-level Pointer

This is the swiStory product repo (`eangao/swistory`, default branch `dev`). It is mounted inside the Veloxspire Cowork project at `01-product-engine/cpo/vp-product-swistory/_codebase/swistory/` but is its own independent git repository.

## Where things live

| Need | Path |
|---|---|
| Org-chart persona for swiStory VP | Cowork: `01-product-engine/cpo/vp-product-swistory/CLAUDE.md` |
| PRD, build runbook, pricing detail | Cowork: `01-product-engine/cpo/vp-product-swistory/_docs/` |
| Build prompt source (Decision 2026-05-10.04) | Cowork: `00-office-of-the-ceo/chief-of-staff/minutes/2026-05-10-swistory-build-prompt.md` |
| Brand standards (light theme, voice, swi rules) | Cowork: `BRAND-ARCHITECTURE.md` + root `CLAUDE.md` §14 |
| Tech-stack divergence matrix | Cowork: `TECH-STACK.md` |

## Edit discipline (rule 36 + Phase 1 governance)

- This repo is the **write surface** for code. Cowork-side Claude is read-only on `_codebase/`.
- Edits land via Claude Code on Windows or Cursor Composer. Both write to disk; both satisfy rule 36.
- Always commit as `Elmar A. Angao <elmarcera@gmail.com>` — repo-local config already set.

## Non-negotiables (locked Decisions)

| Decision | Effect |
|---|---|
| 2026-05-10.04 | Phase 1 build authorized; scope = creator tool only |
| 2026-05-10.04a (Schema) | `story_pages.regeneration_count integer not null default 0` — no `metadata` jsonb |
| 2026-05-10.04b (PayMongo) | Test mode through Phases 1A–1K; live mode flip inside 1O after DoD #1–8 pass |
| 2026-05-10.04c (Vision) | `ContentReviewer.reviewImage` invoked **K-only** in Phase 1; T/M skip Vision review (Phase 2 gap) |
| 2026-04-17.04 (kids gate) | `apps/kids/` ships zero code until 4 artefacts signed (see `apps/kids/README.md`) |

## Definition of Done (Phase 1)

The 9 acceptance criteria live in the build-prompt minute (Cowork). The binding ones for this repo: clean `npm install`, zero-error `npm run lint` + `npm run typecheck`, clean `drizzle-kit generate` + `migrate`, end-to-end happy path (signup → prompt → 15-page illustrated story + cover + 300 DPI PDF) in <5 min for <$0.80, PayMongo BYOK + Starter checkout works, cost logging matches displayed total, disclaimer + tagline present.

## Don't

- Don't add `parent_accounts` / `child_profiles` / `kids_subscriptions` tables.
- Don't import `@clerk/*` outside `packages/shared/lib/auth/`.
- Don't query Supabase directly from app code — Drizzle for queries, Supabase client only for Realtime subscriptions.
- Don't use Prisma. Don't use raw SQL.
- Don't use any SwiVerse color (`#0a0a12`, `#7c5cfc`, `#ec4899`) anywhere.
- Don't write the words "user", "generate", "viewer", "AI art book", "AI Developer", "swiClip", "swiRead", "swiEdit" in user-facing copy.
- Don't use emojis in product UI. Don't use Taglish.
