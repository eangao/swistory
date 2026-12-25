# Foundation: handoff to the terminal session

Written 2026-12-24 by the cloud session that built roadmap item 1 on `feat/foundation`. The engineer changed the plan mid-session: no PR from the cloud session. A terminal session finishes the item and opens the PR into `dev`.

Design: `docs/superpowers/specs/2026-12-24-foundation-design.md`. Plan: `docs/superpowers/plans/2026-12-24-foundation.md`.

## Where the branch is

Read this first. The cloud session's `git push` of `feat/foundation` was refused by GitHub every time it was tried: "Claude doesn't have GitHub access to eangao/swistory for your organization". If you are reading this file from a clone, the push has since worked. If not, the branch exists only as the git bundle the session sent to the engineer (`swistory-feat-foundation.bundle`, the commits on top of `dev`). To take it in:

```bash
git fetch <path to>/swistory-feat-foundation.bundle feat/foundation:feat/foundation
```

A bundle made before this file was committed lacks this file's commit; the session sends a fresh one after it.

## What was built

- **Removed:** Clerk, Upstash, Vertex, Radix, and the old Phase 1 stubs (routes, webhooks, pipeline stubs, provider stubs, bring your own keys, tiers, ratings), with the unused Sentry, PostHog, dnd-kit, Playwright, react-pdf, Prettier, and dotenv. The old schema files under `packages/shared/lib/db/schema/` stay for item 2.
- **Env:** `packages/shared/lib/env`, the only place `process.env` is read; values are parsed on first use.
- **Sign in clients:** `packages/shared/lib/auth/supabase-server.ts` and `supabase-browser.ts`. No proxy, no sign in page (item 3).
- **Email:** `packages/shared/lib/email`, an `EmailSender` interface with a Resend sender and a recording sender for when there is no key.
- **Database:** `getDb()` connects on first use. `drizzle.config.ts` needs no database for `db:generate` and `db:check`, and loads `apps/creator/.env.local` for `db:migrate`.
- **Trigger.dev:** `apps/creator/trigger.config.ts` (ffmpeg on the worker, three attempts) and a `ping` task in `apps/creator/src/trigger/`.
- **The look:** every `--swi-*` token in `packages/ui/styles/theme.css` with the mock's values, the shadcn role variables mapped onto them, Tailwind's own palette switched off.
- **Components:** shadcn `base-nova` set up in `packages/ui` and `apps/creator`, a first `Button`, `cn()`, and the GSAP wrapper.
- **The creator app:** moved to `src/`, one placeholder page at `/` in the new look.
- **Checks:** Vitest from the root with a project per workspace, ESLint (`eslint-config-next`) from one shared flat config, and `ci` running lint, typecheck, test, `db:check`, and build.
- **Guards** in `tests/`: no old vendor, no colour outside the theme file, env read in one place, GSAP through one wrapper, banned words and emoji out of copy, context files that match the repo, checks that are real.
- **Docs:** `AGENTS.md`, the five nested context files, `README.md`, the placeholder READMEs, `.env.example`, `docs/archive/`, the changelog line, and item 1's row in the roadmap.

## Every call the session made itself

Each is also marked "(my call)" in the design doc, except 19 to 22, which came up while building.

1. Unused packages outside the new stack were removed with the old vendors: Sentry, PostHog, dnd-kit, Playwright, react-pdf, Prettier, dotenv.
2. `packages/config/tailwind` is removed; Tailwind v4 is configured in CSS.
3. `packages/shared/lib/storage/r2.ts` is kept as it was, until the first item that stores a file.
4. `packages/shared/lib/db/index.ts` connects on first use (`getDb()`) and loses the Supabase Realtime helper.
5. `@anthropic-ai/sdk` moves to `packages/story-engine`, at SwiVerse's version, ready for item 10.
6. The creator app moves to `src/` with the `@/` alias.
7. Package imports follow shadcn's monorepo convention (`@swistory/ui/components/button`).
8. The tokens live in `packages/ui/styles/theme.css`, not the creator's `globals.css`, so the reader app shares them.
9. Light theme only. A danger colour was added (`#B3261E`); the mock shows no error state. Tailwind's own palette is switched off, so only the `swi` colours exist.
10. Env values are parsed on first use, not at import, so `ci` can build with none set. SwiVerse parses at import.
11. No proxy and no sign in here (item 3). The old no-op `middleware.ts` is deleted.
12. The Trigger.dev project ref comes from `TRIGGER_PROJECT_REF`, with a placeholder until the project exists.
13. With no Resend key, email is recorded and not sent. The default from address is `swiStories <noreply@swistories.com>` until `EMAIL_FROM` is set.
14. The provider registry and mock adapters are left to item 2, as the roadmap splits it (the direction design lists them under project 1).
15. Vitest runs from the root with a project per workspace. No coverage threshold yet.
16. `ci` also runs `db:check` and the build.
17. The placeholder page drops the tagline and the old disclaimer; item 3 decides them.
18. `DEFERRED.md` is archived to `docs/archive/`. The old `docs/scope/` and `docs/specs/` were never committed, so there was nothing to move.
19. The env file is `apps/creator/.env.local` (where Next.js reads it); `drizzle.config.ts` loads the same file.
20. The empty `migrations/meta/_journal.json` that `db:check` writes on its first run is committed. It cannot be deleted from a session, and `ci` would rewrite it on every run.
21. The old stubs were removed with `git rm` on named files, never a folder sweep, because the settings deny a recursive delete under `apps` and `packages`.
22. SwiVerse was attached to the session read-only, to copy from.

Smaller rulings made while building:

- All later tasks' packages were installed in the first task, so the lockfile was written once.
- `packages/ui/lib/utils.ts` (`cn`) was created in the first task so the package had something to typecheck.
- Vitest compiles JSX with oxc's automatic runtime, because Vitest 4 ignores the esbuild option.
- The lockfile was written by npm 11 (what Node 24 ships); `packageManager` still says npm 10.9.0.
- The commit author was set to `Elmar A. Angao` in the clone's local git config, as `AGENTS.md` asks; the clone arrived without it.

## The checks that were run

On Node 24, with no environment values set.

From a clean `npm ci`, before the review fixes: `npm run lint`, `npm run typecheck`, `npm run test` (139 tests), `npm run db:check`, and `npm run build` all exited 0.

After the review fixes, each was run again in place and passed:

- `npm run lint`: 0 problems
- `npm run typecheck`: 4 workspaces and the root files
- `npm run test`: 148 tests in 15 files
- `npm run db:check`: fine
- `npm run build`: `/` prerendered as static

Also:

- `drizzle-kit generate` runs with no database. Proven with a throwaway config writing to a temp folder; nothing was generated into the repo.
- The built placeholder page was opened in headless Chromium at 1280 and 390 wide: Baloo 2 headings, Nunito body, the mock's colours, no sideways scroll at phone width.
- A fresh reviewer read the whole branch and found nothing critical. Its five important findings were fixed in `fix(foundation): what the branch review found`, each with a test that failed first.

## What the session could not see or do

- **Push the branch.** Refused by GitHub, as above. Nothing of this branch is on GitHub unless a later push worked.
- **Open the PR.** Not done, by the engineer's change of plan.
- **`ci`.** It has never run on this branch.
- **A clean `npm ci` after the last two commits.** The final runs above were in place.
- **Anything real.** No database, Supabase project, Trigger.dev project, or Resend key was used. `npm run db:migrate` and `npm run trigger:dev` were never run.
- **A real browser or phone.** Only headless Chromium, on the built placeholder page.
- **The shadcn registry.** Not reachable from the cloud session, so `Button` was copied from SwiVerse and restyled, and `components.json` was written by hand; `npx shadcn add` has not been tried against it.

## What is left for the terminal session

1. Get the branch (from GitHub or the bundle) and run `npm ci`, then the five checks.
2. Push `feat/foundation` and open the PR into `dev`. The PR description the cloud session drafted was sent to the engineer as `foundation-pr-body.md`; the list of calls above is the same list.
3. See `ci` green.
4. Walk the placeholder page in a browser, desktop and phone width.
5. Update item 1's row in `docs/superpowers/roadmap.md` (it says "In review (`feat/foundation`)") when the PR merges.

## Minor findings left open

From the branch review; none blocks the item.

- `@react-email/render` is installed only through `react-email`; declare it when the first email is sent.
- The recording email sender keeps every email in memory; cap it or warn before a deployment could run without a Resend key.
- `packageManager` says npm 10.9.0; the lockfile was written by npm 11.
- The env and import guards miss unusual forms (`process["env"]`, `require("gsap")`, `optionalDependencies`).
- `getDb()` keeps its pool in module state, so dev hot reload can open more than one.
- An env value of a single space passes as set, and `NEXT_PUBLIC_SITE_URL` accepts any scheme.
- `clientEnv()` is all or nothing: a missing `NEXT_PUBLIC_SITE_URL` breaks the Supabase clients, which do not use it.
- `packages/config/eslint/index.js` is itself never linted.
- The placeholder page's copy mentions video, which arrives in item 16.

## What the terminal session did (2026-12-24)

On the engineer's Windows computer, Node 24.16, npm 11.13.

- The push had worked: the branch was taken from GitHub, not the bundle. `dev` was merged in (the two stages of the roadmap). Three files conflicted and were settled by hand: `CHANGELOG.md` (both lines kept), the roadmap (item 1 keeps its Terminal list beside its design and plan), and `AGENTS.md` (the foundation's rewrite).
- `npm install`, then a clean `npm ci`: both fine, the lockfile unchanged.
- The five checks. Lint, typecheck, `db:check`, and build passed. One test failed on Windows only: a guard compared `ci.yml` to text with LF line ends, and a Windows checkout has CRLF. Fixed in `tests/repo-files.ts`, where every guard reads its files. After it: 150 tests in 15 files.
- `drizzle-kit generate` with no database set, through a throwaway config writing outside the repo: seven tables read, one SQL file written, nothing left in the repo.
- The placeholder page on `next dev`, in Chrome: Baloo 2 headings, Nunito body, the mock's colours, the fonts served from the app itself, no console error. At desktop width and in a 360 wide frame: no sideways scroll, nothing cut off.
- `AGENTS.md` now gives the two stages; the branch's rewrite was older than that change and still told a cloud session to open the PR.
- `docs/archive/` is no longer tracked. The engineer decided on 2026-12-24 that the archive stays on his computer, and the roadmap says the same. The old deferral list is in the history of `dev` (`DEFERRED.md`). This undoes call 18 above.

Not done, and why:

- `apps/creator/.env.local` with the dev Supabase values, and the Trigger.dev dev worker: see the PR.
- `npx shadcn add` against the hand-written `components.json`: still not tried.
