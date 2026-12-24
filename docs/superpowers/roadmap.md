# Roadmap

The start to finish roadmap for the new direction, in build order. The direction itself is in `specs/2026-12-24-new-direction-design.md`; read it first. Each item below gets its own brainstorm, design doc in `docs/superpowers/specs/`, and plan in `docs/superpowers/plans/`. Mark an item done when its PR merges, with the date, the PR number, the design doc, and the plan.

Written 2026-12-24. Lines marked **(my call)** were chosen by the agent. The engineer can change any of them.

## How to read it

- **A wave** is a set of items that can be built at the same time, each in its own cloud session, branch, and PR. A wave opens when the items it needs are merged into `dev`.
- **An item** is one cloud session's work: one branch, one PR into `dev`.
- **Needs** names the items that must be merged first.
- **Owns** names the folders the item may change. Two items in one wave never own the same folder. That is what makes them safe to run side by side.

## Status

| # | Item | Wave | Needs | Status |
|---|---|---|---|---|
| 1 | Foundation | 0 | | In review (`feat/foundation`) |
| 2 | The book contract, the schema, and the sample book | 1 | 1 | To do |
| 3 | Sign in and the creator shell | 2 | 2 | To do |
| 4 | Read mode | 2 | 2 | To do |
| 5 | The Bible lookup | 2 | 2 | To do |
| 6 | The making job | 2 | 2 | To do |
| 7 | Downloads | 2 | 2 | To do |
| 8 | Create and the story plan | 3 | 3 | To do |
| 9 | Review, Cover, and Characters | 3 | 3, 6 | To do |
| 10 | Real words | 3 | 5, 6 | To do |
| 11 | Real pictures | 3 | 6 | To do |
| 12 | The read-aloud voice | 3 | 6 | To do |
| 13 | Picture credits and payment | 4 | 3, 8, 9 | To do |
| 14 | swistory.com, first version | 4 | 3, 4 | To do |
| 15 | The real round and Release 1 | 5 | 1 to 14 | To do |
| 16 | Story video and Watch | 6 | 15 | To do |
| 17 | swiStory's own library | 6 | 15 | To do |
| 18 | Creators publish free books | 7 | 17 | To do |
| 19 | Membership and creator earnings | 8 | 18 | To do |

Release 1 is items 1 to 15: a parent makes a book on creator.swistory.com and their child reads it on swistory.com.

## Rules for parallel cloud sessions

These keep sessions from breaking each other. Every session follows them.

1. **One item, one session, one branch, one PR.** The branch is `feat/<item-topic>` from the newest `dev`. The session never pushes to `dev` or `main` and never merges; the engineer merges.
2. **Stay inside what the item owns.** If the work needs a change in a folder another open item owns, stop and say so in the PR. Do not make the change.
3. **Mock providers only.** A cloud session has no provider keys, no payment keys, and no database password. It builds and tests on the mock adapters and the sample book. Real runs are the engineer's, in item 15.
4. **One migration at a time.** Two branches that each add a Drizzle migration cannot both merge, because the migration journal conflicts. Item 2 creates the tables for all of Release 1 so that later items rarely need one. An item that still needs a migration says so in its design; only one such item is open at a time, and its migration is made again on top of `dev` right before its merge. The engineer applies migrations to the dev database, and to prod before the merge.
5. **Shared files take one small change each.** `CHANGELOG.md` gets one line under `[Unreleased]`. This file gets a change only to the item's own row and its own section. `AGENTS.md` and the nested context files get a change only for what the item adds. `package-lock.json` is never merged by hand: after bringing in `dev`, run `npm install` again and commit the result.
6. **The contract is fixed.** The book's shape, the provider interfaces, and the sample book come from item 2. An item that needs the contract changed stops and says so; the change is its own small PR, merged before the item goes on.
7. **Bring in `dev` before asking for review** (`git fetch`, `git merge origin/dev`), then run the checks again.
8. **Checks before the PR:** `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and `npm run db:check` when the schema changed. The PR says what was run and what was not seen (a cloud session cannot walk the app in a browser against the real database; the engineer does the browser walk).
9. **No more than three items open at once (my call).** The engineer reads and merges every PR, so he is the limit, not the sessions.

## What only the engineer does

- Creates the accounts: Supabase (dev and prod), Trigger.dev, Cloudflare R2, fal, Resend, PayMongo, Vercel. Sets the environment values.
- Applies migrations to dev and prod.
- Walks each merged item in a browser on the mock providers, desktop and phone width.
- Runs anything that spends real money.
- Confirms in writing, before item 14 starts, that swistory.com ships on the terms in section 10 of the direction design.
- Sets every price and number (kept out of this public repo). Prices are brainstormed after everything is built (the engineer's call, 2026-12-24). Until then every price, pack size, credit cost, and free allowance is a row in a prices table with a placeholder value, never typed in code or copy, so setting the real numbers later needs no code change. Nothing is sold for real money before that brainstorm.
- Merges every PR.

## Starting a cloud session

Paste this, with the item's number and name filled in:

```
Build roadmap item <N>, "<name>", from docs/superpowers/roadmap.md.

Read first: AGENTS.md, docs/superpowers/roadmap.md (the rules for parallel
cloud sessions and item <N>), and
docs/superpowers/specs/2026-12-24-new-direction-design.md. Where the
direction design or the roadmap differ from AGENTS.md, they win.

Follow the superpowers flow: brainstorm, write the design doc, write the
plan, build test first, review, verify. I am not at the keyboard for
questions: where the direction design and the roadmap do not answer
something, make the call, mark it "(my call)" in the design doc, and list
those calls in the PR.

Stay inside what item <N> owns. Use mock providers only. Branch from dev as
feat/<topic>, push the branch, and open a PR into dev. Do not merge.
```

## Wave 0: the foundation (one session, alone)

### 1. Foundation

Move the repo onto the stack in section 6 of the direction design. Nothing else can start until this merges, because every later item stands on it.

- Remove Clerk, Upstash, Vertex, and the old Phase 1 stubs (routes, pipeline stubs, bring your own keys). The old schema files stay until item 2 rewrites them.
- Add Supabase Auth helpers, the Trigger.dev config, shadcn `base-nova`, GSAP, Resend, Vitest, real ESLint, and the `ci` workflow, following SwiVerse.
- Put the mock's colours, fonts, and radii into the `--swi-*` tokens.
- `npm run db:generate` and `npm run db:check` run with no database.
- Rewrite `AGENTS.md` and the nested context files for the new direction, with the rules above. Move the old `docs/scope/` and `docs/specs/` to `docs/archive/`.

**Owns:** the whole repo.
**Done when:** a clean `npm install`, then lint, typecheck, test, and build are green in `ci`; the creator app shows a placeholder page in the new look; no old vendor is left in `package.json`.
**Design:** `specs/2026-12-24-foundation-design.md`. **Plan:** `plans/2026-12-24-foundation.md`.

## Wave 1: the contract (one session, alone)

### 2. The book contract, the schema, and the sample book

The one item every parallel item depends on. It fixes the shapes so that five sessions can build against them without talking to each other.

- The book's shape as Zod schemas and types: book, page, character, cover, narration with word timings, tap target, who can see it, the states (draft, making, failed, in review, approved).
- The tables for all of Release 1 in one migration: accounts, consent, books, pages, characters, narration, jobs and their stages, provider calls with cost, the ledger with both kinds of credits, orders, device links, private links.
- One interface per capability (story plan, story, rewrite, faithfulness check, picture, picture safety check, voice, screen), the registry (`PROVIDER_<CAPABILITY>`), and a mock adapter for each.
- The sample book: its story, placeholder pictures, and a recorded narration with word timings, as files in the repo.
- A fake database for tests, as SwiVerse has.

**Owns:** `packages/shared/lib/db/`, `packages/story-engine/` (contract, providers, mocks, sample).
**Done when:** a test makes the sample book through the mock adapters and reads it back in the book's shape; the migration applies cleanly to an empty database.

## Wave 2: five items side by side

All five need only item 2. Run up to three at a time.

### 3. Sign in and the creator shell

Sign in by email code or Google, consent to terms and privacy, the header with the four steps and both balances, My books (empty and filled), Settings, the landing page. Phone and desktop.

**Owns:** `apps/creator/` (sign in, shell, landing, My books, Settings), `packages/shared/lib/auth/`.
**Done when:** a new visitor signs in on the dev project and lands on an empty My books; a signed out visit to a creator page goes to sign in.

### 4. Read mode

The reading screen as one shared component, fed by the book's shape: cover, pages, the end with Talk about it, page turn, gentle movement, the tap, Read to me with each word lit, reduced motion, tablet and phone. Built and tested against the sample book. Decides how the tap target works (direction design, section 7).

**Owns:** `packages/ui/read-mode/`.
**Done when:** the sample book reads from cover to end on a phone and a tablet width, with the voice and the lit word in step.

### 5. The Bible lookup

Pure code, no provider: the bundled public-domain Bibles (World English Bible, King James Version), a parser for references ("Luke 15:3-7"), a check that a reference exists, the text of a passage, and a verse for a closing verse. Leaves the Catholic books as a question for the engineer, with the lookup built so they can be added.

**Owns:** `packages/story-engine/bible/`.
**Done when:** every reference in the source documents' test table resolves to its text, and a made-up reference is refused.

### 6. The making job

The background job that makes a book, on mock stages: the orchestrator, one stage per step (story, characters, pictures, cover, voice), retries, live progress, cancel, a failed state with the credits back, and the making screen's data.

**Owns:** `apps/creator/src/trigger/`, `packages/story-engine/stages/`.
**Done when:** starting the job on mocks fills the sample book page by page with live progress, and a stage made to fail ends in the failed state.

### 7. Downloads

From an approved book: the print-ready PDF, the cover with the title drawn by the app (and without it), and the pictures as a ZIP. Decides print size and resolution with the engineer.

**Owns:** `packages/story-engine/export/`.
**Done when:** the sample book's PDF opens with every page and embedded fonts, and the ZIP holds one picture per page.

## Wave 3: five items side by side

### 8. Create and the story plan

The Create screen from the mock: the kind of story, the idea box, "Write my story plan", the editable plan card, no matching passage, declined, the helpers (chips, Inspire me), age, length, picture style with Suggested, and "Create my story book" with its cost on the button. On mock providers.

**Owns:** `apps/creator/` (create). **Needs:** 3.

### 9. Review, Cover, and Characters

The making screen, the review screen with approve per page, new picture, rewrite words, the faithfulness list, the cover screen, the character screen, and Approve all. Editing an approved page unapproves it. On mock providers.

**Owns:** `apps/creator/` (books: making, review, cover, characters). **Needs:** 3, 6.

### 10. Real words

The Anthropic adapters for the story plan, the story, rewrite, and the faithfulness check, with the prompts, Zod parsing with one repair round, declines, and the lookup from item 5 feeding the passage text. Tested on recorded answers; the real run is item 15.

**Owns:** `packages/story-engine/providers/anthropic*`, `packages/story-engine/prompts/`. **Needs:** 5, 6.

### 11. Real pictures

The fal adapter for character references, page pictures, and the cover, the picture safety check, cost logging, and the eight styles. The session checks fal's model page for the model and its inputs before writing a call. Tested on recorded answers.

**Owns:** `packages/story-engine/providers/fal-image*`, `packages/story-engine/styles/`. **Needs:** 6.

### 12. The read-aloud voice

The voice adapter with word timings, narration stored per voice, made again when a page's words change, and the three voices in Settings. Tested on recorded answers.

**Owns:** `packages/story-engine/providers/fal-voice*`. **Needs:** 6.

## Wave 4: two items side by side

### 13. Picture credits and payment

The ledger in use (debit at the start of a job, refund on failure), the free first book under a monthly cap, PayMongo checkout and its webhook in test mode, the Credits page, and the cost on every paid button. Video credits exist in the ledger and are sold from item 16.

**Owns:** `packages/shared/lib/ledger/`, `packages/shared/lib/payments/`, `apps/creator/` (credits, checkout, webhook). **Needs:** 3, 8, 9.

### 14. swistory.com, first version

The reader app: the Our books shelf, linking a child's device with a code from the creator, the private link and its off switch, the grown-up gate, its own sign in page, and Read. No ads, no tracking, no payment yet.

**Owns:** `apps/reader/`. **Needs:** 3, 4, and the engineer's written confirmation.

## Wave 5: Release 1 (the engineer, with a session beside him)

### 15. The real round and Release 1

Run every real provider once, in the engineer's hands and under a spending limit: a real story plan and story, real pictures in three styles on a ten page book, a real voice, a PDF printed, a PayMongo test payment. Fix what the round finds. Then the two Vercel deployments, the two addresses, PayMongo live, and the release checks.

## After Release 1

### 16. Story video and Watch (wave 6)

The first version joins the book's own pictures with slow movement and the read-aloud voice, with the words on screen as a switch. Video credits go on sale. Watch appears beside Read on swistory.com. Generated video comes after, as a dearer choice.

### 17. swiStory's own library (wave 6)

The public shelves on swistory.com, a free shelf that needs no sign in, and the tools for the engineer to put swiStory's own books there. Runs beside item 16: it owns `apps/reader/`, item 16 owns the video stages and the creator's share screens.

### 18. Creators publish free books (wave 7)

Publish from the creator, the review queue, reports, takedown, a page per creator, and swiStory picks.

### 19. Membership and creator earnings (wave 8)

The family membership on swistory.com, Free or Members on a book, the free sample of a Members book, and what creators earn.

## Later

Tagalog and Cebuano, generated video, the books in Catholic Bibles if they are not in Release 1, a printed book by post, mobile apps.
