# Foundation: the repo on the new stack

Written 2026-12-24 for roadmap item 1. The direction is in `2026-12-24-new-direction-design.md`; the item is in `../roadmap.md`. The engineer was away for this session, so every choice those two documents leave open is marked **(my call)** and listed again in the PR.

## 1. Intent

Every later roadmap item stands on this one. When it merges, a cloud session can branch from `dev`, run `npm install`, and have lint, typecheck, tests, and a build that all mean something, on the stack the direction design names, with nothing left of the old vendors or the old Phase 1 stubs to trip over.

It adds no product feature. The only thing a person sees is a placeholder page in the new look.

## 2. Goals, non-goals, anti-goals

**Goals**

- A clean `npm install`, then `npm run lint`, `typecheck`, `test`, `build`, and `db:check` all pass with no environment values set, locally and in `ci`.
- No Clerk, Upstash, Vertex, or Radix package in any `package.json`, and no code that imports one.
- The mock's colours, fonts, and radii are the values of the `--swi-*` tokens, in one file both apps can share.
- The creator app builds and shows a placeholder page in that look.
- The pieces later items build on are in place and tested: the env reader, the Supabase Auth clients, the Trigger.dev config with one task, the email sender, the shadcn `base-nova` setup with a first component, the GSAP wrapper, Vitest, real ESLint, and the `ci` workflow.
- `AGENTS.md` and the nested context files describe the repo as it now is.

**Non-goals**

- Sign in, the proxy that guards pages, consent, or any screen but the placeholder (item 3).
- The book's shape, the new schema, a migration, the provider registry, the mock adapters, the sample book, the fake database (item 2).
- Any real provider call. No key is needed or read.
- `apps/reader` (item 14). It stays without a manifest.

**Anti-goals**

- A check that passes because it is empty: a `lint` script that echoes, a `test` task with no tests.
- A build that needs a secret. A cloud session and `ci` have none.
- A lint, typecheck, or coverage setting loosened to get green.

## 3. Constraints

- The repo's settings deny deleting anything under `packages/shared/lib/db/`. The old schema files stay; item 2 rewrites them. They may be edited.
- The same settings deny a recursive forced delete of `apps*` and `packages*`. The old stubs are removed file by file with `git rm` on named, tracked files, never a folder sweep, so each removal is in the diff and can be brought back.
- The same settings deny `git clean` and `git reset --hard`, so `drizzle-kit generate` is never run into the real migrations folder here: its output could not be removed.
- This repo is public. No prices, no secrets, no internal notes.
- Banned in copy: "user", "generate", "viewer", "AI art book", emojis, Taglish. No vendor or model name in product copy.
- No hex colour outside the token file. No SwiVerse colour anywhere.
- The cloud session's network reaches the npm registry and Google Fonts, not the shadcn registry. shadcn components are copied from SwiVerse, which already has them in `base-nova`.

## 4. Approaches

Three ways to lay the foundation were weighed.

1. **Keep the workspaces, move each part to the workspace the direction design names (picked).** The creator app keeps `apps/creator`; shared code stays in `packages/*`. SwiVerse's single `src/` tree is split across them. More wiring now (a vitest project per workspace, one ESLint config for the tree), but item 14's reader app then shares the tokens, the components, and the Supabase clients without a refactor, and the roadmap's "owns" folders already assume this layout.
2. **Collapse to one app like SwiVerse, split later.** The fastest copy from SwiVerse. Ruled out: the direction design chose two apps and keeps the workspaces, and every "owns" line in the roadmap names workspace folders.
3. **Keep the old stubs and swap vendors inside them.** The least deleted. Ruled out by the direction design: the stubs throw, and they are shaped around what is dropped (ratings, tiers, bring your own keys).

## 5. The design

### 5.1 What is removed

- **Packages:** `@clerk/nextjs`, `@upstash/qstash`, `@upstash/ratelimit`, `@upstash/redis`, `@google-cloud/aiplatform`, every `@radix-ui/*`.
- **Also removed, unused and not in the new stack (my call):** `@sentry/nextjs`, `posthog-js`, `posthog-node`, `@dnd-kit/*`, `@playwright/test`, `@react-pdf/renderer`, `prettier`, `eslint-config-prettier`, `dotenv`. An item that needs one adds it back (item 7 decides how the PDF is made).
- **Creator app:** every route and page under `app/` except the root layout and page; the API routes and webhooks; `middleware.ts`; the old footer with its disclaimer and tagline (the direction design leaves both open for item 3).
- **`packages/shared`:** `lib/ai/`, `lib/queues/`, `lib/cost-tracking/`, `lib/payments/`, `types/`, the empty `schemas/`, and the Clerk auth stubs.
- **`packages/story-engine`:** the four pipeline stubs.
- **`packages/ui`:** the old button and the rating badge.
- **`packages/config/tailwind`:** removed (my call). Tailwind v4 is configured in CSS; the preset was unused and repeated the token names.
- **`DEFERRED.md`:** moved to `docs/archive/`. Each of its items is either done here (real ESLint) or gone with the old direction.

Kept on purpose:

- `packages/shared/lib/storage/r2.ts` (my call). It is working code, not a stub, and R2 stays. It is replaced when SwiVerse's R2 client is copied by the first item that stores a file.
- The old schema files, untouched. `lib/db/index.ts` loses its Supabase Realtime helper (Trigger.dev Realtime replaces it) and stops throwing at import when `DATABASE_URL` is missing (my call): it connects on first use, so a build and a test never need a database.
- `@anthropic-ai/sdk`, moved to `packages/story-engine` at SwiVerse's version (my call), ready for item 10.

### 5.2 Layout after this item

```
apps/creator/
  src/app/            layout.tsx, page.tsx (the placeholder), globals.css
  src/trigger/        ping.ts (item 6 adds the making job here)
  trigger.config.ts
  components.json
packages/shared/lib/
  env/                schema.ts, parse.ts  (the only place process.env is read)
  auth/               supabase-server.ts, supabase-browser.ts
  email/              sender.ts (interface), resend.ts (the one file importing resend)
  db/                 as before; item 2 rewrites
  storage/r2.ts       as before
packages/ui/
  styles/theme.css    every --swi-* token and the Tailwind bridge
  components/         button.tsx (shadcn base-nova)
  lib/                utils.ts (cn), gsap.ts
  components.json
packages/story-engine/  an empty package with its manifest; item 2 fills it
packages/config/
  typescript/         as before
  eslint/             the one shared flat config
tests/                repo guards (vendors, colours, copy words)
eslint.config.mjs  vitest.config.mts  drizzle.config.ts
```

The creator app moves to a `src/` folder with the `@/` alias (my call). The roadmap already puts the tasks at `apps/creator/src/trigger/`, and SwiVerse's files use `@/`, so copies need fewer edits.

Package imports follow shadcn's monorepo convention (my call): `@swistory/ui/components/button`, `@swistory/ui/lib/utils`, `@swistory/ui/styles/theme.css`; `@swistory/shared/env`, `@swistory/shared/auth/supabase-server`, and so on. Packages still export TypeScript source with no build step.

### 5.3 Tokens

One file, `packages/ui/styles/theme.css`, holds every value (my call: the direction design puts the tokens in `packages/ui` so both apps share them; `AGENTS.md` had them in the creator's `globals.css`). Each app's `globals.css` imports Tailwind, this file, and tells Tailwind to scan `packages/ui`.

Values come from the mock's `UI-SPEC.md` table and its HTML:

| Token | Value | From the mock |
|---|---|---|
| `--swi-ground` | `#F2F6FC` | page background |
| `--swi-surface` | `#FFFFFF` | cards, inputs |
| `--swi-surface-soft` | `#FBFCFE` | quiet panels |
| `--swi-track` | `#E6ECF6` | step and progress tracks, dividers |
| `--swi-border` | `#D6DFEC` | card and chip borders |
| `--swi-border-strong` | `#B9C6DA` | unselected choice outlines |
| `--swi-ink` | `#16233F` | text |
| `--swi-ink-muted` | `#51607A` | secondary text |
| `--swi-primary` | `#1F3B8A` | main buttons, links, selected outlines |
| `--swi-primary-hover` | `#2D4FA8` | the lighter blue the mock uses on blue |
| `--swi-primary-fg` | `#FFFFFF` | text on primary |
| `--swi-accent` | `#FFC53D` | selected chips, the lit word |
| `--swi-accent-border` | `#E0A100` | border of accent chips |
| `--swi-accent-tint` | `#FFF8DF` | the story plan box |
| `--swi-accent-soft` | `#FFF1C9` | soft yellow fills |
| `--swi-accent-ink` | `#6B4700` | text on soft yellow |
| `--swi-success` / `--swi-success-tint` | `#17734A` / `#E3F4EA` | Approved, Ready |
| `--swi-warning-ink` | `#8A5A00` | To check |
| `--swi-danger` | (my call) | the mock has no error colour; one is picked to pass 4.5:1 on white |

Fonts: `--swi-font-display` is Baloo 2 (600, 700), `--swi-font-body` is Nunito (400, 600, 700), loaded with `next/font/google` in the app's layout. Radii: `--swi-radius-card` 20px, `--swi-radius-field` 14px, `--swi-radius-pill` 999px, plus the mock's 12px and 8px as `--swi-radius-tile` and `--swi-radius-chip`. Sizes: `--swi-touch` 44px, `--swi-touch-read` 72px.

The file also maps shadcn's role variables (`--background`, `--primary`, `--ring`, ...) onto the `--swi-*` tokens, as SwiVerse maps them onto its own, so `base-nova` components work unchanged. Light only: there is no dark block (my call; the mock has one theme).

Utilities stay as the repo knows them: `bg-swi-*`, `text-swi-*`, `border-swi-*`, `rounded-swi-*`, `font-display`, `font-sans`.

A contrast test (as SwiVerse has) proves every text pair the tokens are meant for is at least 4.5:1. A token test proves the values match the table above (ten rows are in the mock's `UI-SPEC.md`; the rest were read from the mock's HTML), so a later edit to the look is a deliberate one.

### 5.4 Env

`packages/shared/lib/env/` copies SwiVerse's pattern: Zod schemas and `parseEnv`, which throws naming every missing variable. It is the only place `process.env` is read (a guard test checks this; `storage/r2.ts`, kept as it is, is the one named exception until it is replaced).

One difference (my call): values are parsed on first use, not at import. SwiVerse parses at import and fails the build on a missing value; here `ci` builds with no values at all, so a build must not read them. `next.config.ts` therefore does not import the env.

Schemas in this item: `clientEnvSchema` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`), `dbEnvSchema` (`DATABASE_URL`), `emailEnvSchema` (`RESEND_API_KEY`, `EMAIL_FROM`). Later items add theirs. `.env.example` is rewritten to these names, with the provider and payment sections left as commented headings for the items that own them.

### 5.5 Supabase Auth clients

`packages/shared/lib/auth/supabase-server.ts` and `supabase-browser.ts`, copied from SwiVerse and changed only to read the env lazily. The server client takes Next's cookie store; the browser client is the plain one. They are the only files that import `@supabase/ssr`.

Not here (item 3 owns them): the proxy that refreshes the session and guards pages, sign in, consent, the account gate.

### 5.6 Trigger.dev

`apps/creator/trigger.config.ts`: `dirs: ["./src/trigger"]`, the ffmpeg build extension (the direction design asks for ffmpeg on the worker), SwiVerse's retry defaults, `maxDuration` 3600. The project ref comes from `TRIGGER_PROJECT_REF`, with a placeholder when unset (my call): the engineer has not created the project yet, and the ref is not a secret.

One task, `ping`, in `src/trigger/ping.ts`, so the folder is real and the SDK is proven to load under test. It answers `{ ok: true, at }`. `npm run trigger:dev` is added for the engineer; a cloud session cannot run it.

### 5.7 Email

`packages/shared/lib/email/`: an `EmailSender` interface (`send({ to, subject, react })`), and `resend.ts`, the one file that imports `resend`. With no `RESEND_API_KEY` the factory returns a sender that records the email and sends nothing (my call), so the flow runs with no keys, as the direction design asks. `react-email` is installed for templates; no template is written until an item sends an email.

### 5.8 Components and GSAP

- `components.json` in `packages/ui` and in `apps/creator`, style `base-nova`, pointing at `@swistory/ui`.
- `Button` is SwiVerse's `base-nova` button on `@base-ui/react`, restyled to the mock: pill radius, 44px minimum height, the `primary`, `outline`, `ghost`, and `accent` looks the mock uses. Later items add components the same way.
- `packages/ui/lib/gsap.ts` is SwiVerse's wrapper without ScrollTrigger (Read mode does not scroll): it exports `gsap` and `shouldSkipAnimations()` for reduced motion. A guard test fails if `gsap` is imported anywhere but through it. The direction design allows GSAP in Read mode only; this item installs it and uses it nowhere.

### 5.9 The placeholder page

One server component at `/`, from the mock's landing page and nothing an item 3 session would have to undo: the swiStories wordmark in the header, the heading "Story books for your child, made from your idea", the lead line, a quiet "We are building this" pill, the four "How it works" steps (with "story plan", not "story prompt"), and the mock's footer line. No links to pages that do not exist. No tagline, no old disclaimer.

### 5.10 Tests, lint, CI

- **Vitest** at the root, one config with a project per workspace (my call, so the reader app's own `@/` alias fits later). Globals on, `node` by default, `jsdom` per file by docblock, tests beside their source, a `server-only` stub, as SwiVerse. `npm run test` runs `vitest run`; `test:coverage` exists but no threshold is set yet (my call: there is too little code for a number to mean anything; item 2 sets it).
- **ESLint** flat config: `packages/config/eslint` exports the shared config (`eslint-config-next` core web vitals and typescript, following SwiVerse), the root `eslint.config.mjs` re-exports it, and every workspace's `lint` script is `eslint .`. No Prettier, as SwiVerse.
- **Repo guards** in `tests/`: no old vendor in any manifest; no hex colour outside `theme.css`; no SwiVerse colour anywhere; `process.env` only under `lib/env/` (and config files); `gsap` only through the wrapper.
- **`ci`** runs on Node 24 from `.nvmrc`: `npm ci`, lint, typecheck, test, `db:check`, build. Build is added because the roadmap's done line names it.

### 5.11 Database commands

`drizzle.config.ts` takes one thing from SwiVerse: it reads `DATABASE_MIGRATE_URL` directly and falls back to an empty string, so `db:generate` and `db:check` need no database. The schema path, the `out` folder (`packages/shared/lib/db/migrations`, which item 2 owns), and `casing: 'snake_case'` stay as they are. `db:generate` is proven with a throwaway copy of the config whose `out` is a temp folder. `db:check` is added. No migration is generated in this item: the schema is the old one, and item 2 makes the first migration from the new one.

### 5.12 Docs

- `AGENTS.md` rewritten for the new direction: the stack, the layout, the commands, the rules (including the roadmap's nine rules for parallel sessions, written out), and the don'ts that survive. The nested context files (`apps/creator`, `packages/shared`, `packages/story-engine`, `packages/ui`, `packages/config`) rewritten to match.
- `README.md` rewritten short.
- `docs/archive/` created with `DEFERRED.md` in it. The old `docs/scope/` and `docs/specs/` the roadmap asks to move are not in this repository (they were never committed), so there is nothing to move; the archive's README says so.
- The placeholder READMEs (`apps/reader`, `apps/kids`, `packages/ads`, `packages/content-review`, `packages/ui-kids`) get their gate lines brought up to the new direction and stay otherwise empty.
- The roadmap's row for item 1 and `CHANGELOG.md` get their one line each.

## 6. Versions

Added parts take SwiVerse's versions today: `@supabase/ssr` ^0.12.7, `@supabase/supabase-js` ^2.102.1, Trigger.dev 4.7.6, `@base-ui/react` ^1.3.0, `gsap` ^3.14.2, `resend` ^6.35.0, `react-email` ^6.11.4, `vitest` ^4.1.3, `eslint` ^9, `drizzle-kit` ^0.31.11, `drizzle-orm` ^0.45.4, `lucide-react` ^1.7.0, `shadcn` ^4.1.2, `tw-animate-css` ^1.4.0. Next stays on this repo's 16.2 line and TypeScript on 6 with the strict flags, as the direction design says. `engines.node` becomes `24.x`.

If a copied part does not work with TypeScript 6 (for example the lint parser), the part's version moves, not TypeScript's, and the PR says so.

## 7. Left to the builder

The order of work, file names inside the folders above, the exact Tailwind classes, the wording of the context files, and the danger colour's value.

## 8. My calls, in one list

1. Unused packages outside the new stack are removed along with the old vendors (Sentry, PostHog, dnd-kit, Playwright, react-pdf, Prettier, dotenv).
2. `packages/config/tailwind` is removed.
3. `r2.ts` is kept as it is.
4. `lib/db/index.ts` connects on first use and loses the Realtime helper.
5. `@anthropic-ai/sdk` moves to `packages/story-engine`.
6. The creator app moves to `src/` with the `@/` alias.
7. Package imports follow shadcn's monorepo convention.
8. The tokens live in `packages/ui/styles/theme.css`, not the creator's `globals.css`.
9. Light theme only; a danger colour is added.
10. Env values are parsed on first use, so a build needs none.
11. No proxy and no sign in here; the old no-op `middleware.ts` is deleted.
12. The Trigger.dev project ref is read from `TRIGGER_PROJECT_REF` with a placeholder.
13. With no Resend key, email is recorded and not sent.
14. The provider registry and the mock adapters are left to item 2, as the roadmap splits it (the direction design's project 1 lists them).
15. Vitest runs from the root with a project per workspace; no coverage threshold yet.
16. `ci` also runs `db:check` and the build.
17. The placeholder page drops the tagline and the old disclaimer.
18. `DEFERRED.md` is archived.
