# swiStory — Repo-level Pointer

> **The direction changed on 2026-12-24.** swiStory is now story books for children (Bible stories and character-building stories) in two apps, on SwiVerse's stack. Read `docs/superpowers/specs/2026-12-24-new-direction-design.md` and `docs/superpowers/roadmap.md` first. Where they differ from this file (the stack, the locked decisions, the theme, the scope), they win. Roadmap item 1 rewrites this file. Every roadmap item is built in two stages: a cloud session builds it and pushes the branch without opening a PR, then a terminal session finishes it and opens the PR (see the roadmap).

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

## Stack

- **Language / Runtime**: TypeScript 6 strict (`noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `noImplicitReturns`), Node >=20.10
- **Framework**: Next.js 16.2 App Router with Turbopack and `typedRoutes`, React 19, Tailwind v4 through `@tailwindcss/postcss`
- **Key dependencies**: Drizzle ORM 0.45 + `postgres` on Supabase Postgres, Clerk 7 (`@clerk/nextjs`), Anthropic SDK (Claude Sonnet 4), Google Vertex AI (Imagen 3), Cloudflare R2 through the AWS S3 SDK, Upstash QStash + Redis, PayMongo, `@react-pdf/renderer`, Zod 4
- **Package manager**: npm 10 workspaces (`apps/*`, `packages/*`, `packages/config/*`) driven by Turborepo 2 (`turbo run <task>`)

## Workflow

The project follows the superpowers skills (obra/superpowers, enabled in `.claude/settings.json`), the same way as swiverse.

- Build approach: Tracer Bullet, each feature is built end to end through every layer. Phase 1 scope comes from the Cowork build runbook (table above).
- Flow: `brainstorming`, then a design doc in `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, then `writing-plans` to `docs/superpowers/plans/YYYY-MM-DD-<topic>.md`, then build test first (`test-driven-development`) on a feature branch or worktree, then `requesting-code-review`, `verification-before-completion`, and `finishing-a-development-branch`.
- Git: branch from `dev` (`feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`). Agents may commit and push feature branches and open PRs into `dev`. The engineer decides every merge: never push to `dev` or `main`, force push, or merge a PR. A plain `git push` while on `dev` counts as pushing to `dev`.
- Finishing a branch: show the superpowers option menu and wait for the engineer's pick.
- Commit scope names the topic, for example `feat(story-draft): ...`.
- Every PR has `ci` green and adds its line under `[Unreleased]` in `CHANGELOG.md`, in plain words.
- Worktrees go in `.worktrees/` (gitignored); a new one needs `.env.local` copied in and `npm install`.
- This repo is public: keep secrets, prices under discussion, and internal business notes out of commits and PRs.

## Agent skills

Committed in `.claude/skills/` as real copies, so cloud sessions load them from the clone (sources pinned in `skills-lock.json`).

- `ui-ux-pro-max` (nextlevelbuilder/ui-ux-pro-max-skill): a searchable UI and UX library run with Python 3. The `--swi-*` tokens and the brand rules in this file win over its suggestions; do not run its `--persist` here.

To add or update one: `npx skills add <owner/repo> --skill <name> -a claude-code -p -y --copy`, then commit.

## Commands

```bash
npm install                                 # clean install is DoD #1
cp .env.example .env.local                  # fill in; drizzle.config.ts throws without DATABASE_URL
npm run dev                                 # turbo, all apps in parallel; creator on :3000
npm run typecheck                           # tsc --noEmit per workspace; this is the real gate
npm run lint                                # echo placeholders until the ESLint block in DEFERRED.md lifts
npm run build
npm run db:generate && npm run db:migrate   # drizzle-kit; schema entry is packages/shared/lib/db/schema/index.ts
```

## Specs

New designs and plans go in `docs/superpowers/specs/` and `docs/superpowers/plans/`. The PRD and build runbook live in Cowork (table above).

## Rules

- Every external provider sits behind an interface in `packages/shared/lib/` (auth, db, storage, queues, payments, ai/*). Only the one implementation file imports the vendor SDK. App code imports the `@swistory/shared/<subpath>` export instead.
- `packages/shared/lib/db/index.ts` is the only Postgres entry. It uses `postgres` with `prepare: false` (PgBouncer transaction mode, port 6543) and `casing: 'snake_case'` on both Drizzle and drizzle-kit.
- Theme values live only as `--swi-*` CSS variables in `apps/creator/app/globals.css`. Components use the `bg-swi-*`, `text-swi-*`, `rounded-swi`, `font-display` utilities. No hex literals anywhere else.
- Workspace packages export TypeScript source directly through `package.json` `exports` (no build step). The creator app lists them in `transpilePackages`.
- Stubs throw `not implemented (Phase 1X)` and API routes return 501 until their phase lands. Keep the phase tag visible when you fill one in.
- Open deferrals (the ESLint block, the `middleware.ts` to `proxy.ts` rename in Phase 1F) are tracked in `DEFERRED.md`. Read it before touching lint or auth middleware.
- Placeholder workspaces with no manifest (`apps/kids`, `apps/reader`, `packages/ads`, `packages/content-review`, `packages/ui-kids`) stay empty. Each has a README stating its gate.

## Context files

- [apps/creator/AGENTS.md](apps/creator/AGENTS.md): Next.js creator app (app.swistory.com), routes, API surface, theme tokens
- [packages/shared/AGENTS.md](packages/shared/AGENTS.md): Drizzle schema, provider interfaces and implementations, cost logging
- [packages/story-engine/AGENTS.md](packages/story-engine/AGENTS.md): pipeline orchestrating StoryBrain, ImageGenerator, ContentReviewer
- [packages/ui/AGENTS.md](packages/ui/AGENTS.md): light theme component library bound to swi tokens
- [packages/config/AGENTS.md](packages/config/AGENTS.md): shared TypeScript, ESLint, and Tailwind presets

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
