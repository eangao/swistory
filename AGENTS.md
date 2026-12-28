# swiStories

Story books for children, of two kinds only: Bible stories and character-building stories with Christian values. Two apps, one product: grown-ups make and check a book on creator.swistories.com (`apps/creator`), and a child reads it on swistories.com (`apps/reader`, not built yet).

This is the product repo (`eangao/swistory`, default branch `main`). It is public.

## Read first

| Need | Path |
|---|---|
| What swiStories is, what stays, what goes | `docs/superpowers/specs/2026-12-24-new-direction-design.md` |
| The build order, what each item owns, the rules for parallel sessions | `docs/superpowers/roadmap.md` |
| The look and the 19 screens | `docs/superpowers/specs/2026-12-24-story-book-mock/` (open `mock/index.html`; `UI-SPEC.md` says what each screen does) |
| What the foundation set up, and why | `docs/superpowers/specs/2026-12-24-foundation-design.md` |

Where the direction design or the roadmap differ from this file, they win.

## Stack

- **Language / runtime**: TypeScript 6 strict (`noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `noImplicitReturns`), Node 24 (`engines`, `.nvmrc`)
- **Framework**: Next.js 16.2 App Router (Turbopack, typed routes), React 19
- **Look**: Tailwind CSS v4 (configured in CSS) with shadcn `base-nova` on `@base-ui/react`; GSAP in Read mode only
- **Sign in**: Supabase Auth through `@supabase/ssr` (email code or Google)
- **Data**: Drizzle ORM over postgres.js on Supabase Postgres; Cloudflare R2 for files
- **Background jobs**: Trigger.dev v4, with ffmpeg on the worker
- **Email**: Resend with react-email
- **Providers**: story words through the Anthropic SDK, pictures and voice through fal, each behind the provider boundary (`PROVIDER_<CAPABILITY>=<provider>:<model>`, a mock adapter when unset). The boundary is `packages/story-engine/providers`.
- **Payments**: PayMongo, test mode until Release 1
- **Tests and lint**: Vitest 4, ESLint 9 (`eslint-config-next`), GitHub Actions `ci`
- **Package manager**: npm workspaces (`apps/*`, `packages/*`, `packages/config/*`) driven by Turborepo 2
- **Hosting**: Vercel, one project per app

## Layout

| Folder | Holds |
|---|---|
| `apps/creator` | creator.swistories.com and the Trigger.dev tasks (`apps/creator/src/trigger`) |
| `apps/reader` | swistories.com. No manifest until roadmap item 14. |
| `packages/shared` | env values, the Supabase Auth clients, email, the database schema and client, storage; later the ledger and payments |
| `packages/story-engine` | the book contract, the provider boundary with its mock adapters, the book store, the sample book, the Bible lookup, the job stages, the downloads; later the prompts |
| `packages/ui` | the tokens, the shared components, and later Read mode |
| `packages/config` | the TypeScript presets and the one ESLint config |
| `tests` | guards that hold for the whole repo |
| `packages/ads`, `packages/content-review` | stay empty; each has a README stating why |

## Workflow

The project follows the superpowers skills (obra/superpowers, enabled in `.claude/settings.json`), the same way as SwiVerse.

- Build approach: Tracer Bullet, each feature is built end to end through every layer.
- Flow: `brainstorming`, then a design doc in `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, then `writing-plans` to `docs/superpowers/plans/YYYY-MM-DD-<topic>.md`, then build test first (`test-driven-development`) on a feature branch or worktree, then `requesting-code-review`, `verification-before-completion`, and `finishing-a-development-branch`.
- Git: branch from `main`, or for a roadmap item from its pushed design branch (`feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`). Agents may commit and push feature branches and open PRs into `main`. The engineer decides every merge: never push to `main`, force push, or merge a PR. A plain `git push` while on `main` counts as pushing to `main`.
- `main` is the only long-lived branch, and merging to it deploys production on Vercel with the prod values. Every other branch is a Preview and uses the dev Supabase project, the dev bucket, and Trigger.dev's Development environment, as this computer does. So a branch with a migration has it applied to dev, and then to prod, on the engineer's yes before the merge. The Trigger.dev worker is its own deployment and is the engineer's.
- Finishing a branch: show the superpowers option menu and wait for the engineer's pick. A session started from one of the roadmap's two prompts ends as its stage says, below.
- Always commit as `Elmar A. Angao <elmarcera@gmail.com>`. A fresh clone needs it set: `git config user.name` and `git config user.email`.
- Commit scope names the topic, for example `feat(read-mode): ...`.
- Every PR has `ci` green and adds its line under `[Unreleased]` in `CHANGELOG.md`, in plain words.
- Worktrees go in `.worktrees/` (gitignored); a new one needs `apps/creator/.env.local` copied in and `npm install`.
- This repo is public: keep secrets, prices, and internal business notes out of commits and PRs.

## The two stages of every item

From `docs/superpowers/roadmap.md`, which is the authority and has the full steps and the prompt that starts each stage.

Before the stages, the design: a terminal session brainstorms the item with the engineer and writes its design doc on a `docs/<topic>-design` branch, and pushes it with no PR. The cloud session starts from that pushed branch, so the design reaches `main` inside the item's own PR and `ci` runs once for both. The items it needs must be in `main`.

1. **The cloud session builds it.** It has no keys, no database, and no browser on the real app. It reads the item's design doc, writes the plan from it, builds test first on the mock providers, runs the checks, writes the handoff file (`docs/superpowers/plans/YYYY-MM-DD-<topic>-handoff.md`), and pushes the branch. The cloud session does not open a PR and does not merge.
2. **The terminal session finishes it.** On the engineer's computer, with `apps/creator/.env.local`, the dev database, and a browser, it brings in `main`, runs `npm install`, applies any migration to dev on the engineer's yes, runs the checks again, walks the item in a browser at desktop width and at 360 wide, does the item's Terminal list, fixes what it finds, and finalizes the changelog line, the roadmap row, and the context files. Then the terminal session opens the PR into `main` and watches `ci`. The engineer merges.

The terminal session never spends real money without the engineer's yes in that session. The old planning files stay on the engineer's computer, in an archive folder under docs that git ignores there. No clone has it, and no session adds or pushes it.

## Rules for parallel work

From the roadmap. Both stages follow them.

1. **One item, one branch, one PR.** The branch is `feat/<item-topic>`, started from the item's pushed design branch with the newest `main` merged in. A cloud session may build several items in turn, each on its own branch and pushed before the next starts. No session pushes to `main` or merges.
2. **Stay inside what the item owns.** If the work needs a change in a folder another open item owns, stop and write it in the handoff file. Do not make the change.
3. **Mock providers in the cloud.** A cloud session has no provider keys, no payment keys, and no database password. It builds and tests on the mock adapters and the sample book. Real providers run only in a terminal session, on the engineer's yes.
4. **One migration at a time.** An item that needs a migration says so in its design; only one such item is open at a time, and the terminal session makes its migration again on top of `main` right before the PR. Migrations reach dev and prod only on the engineer's yes.
5. **Shared files take one small change each.** `CHANGELOG.md` gets one line. The roadmap gets a change only to the item's own row and section. This file and the nested context files get a change only for what the item adds. `package-lock.json` is never merged by hand: after bringing in `main`, run `npm install` again and commit the result.
6. **The contract is fixed.** The book's shape, the provider interfaces, and the sample book come from item 2. An item that needs the contract changed stops and says so.
7. **Bring in `main` before the PR** (`git fetch`, `git merge origin/main`), then run the checks again.
8. **Checks before the PR:** `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and `npm run db:check` when the schema changed. The PR says what was run and what was not seen.
9. **Terminal stages run one at a time.** A whole wave may be built in the cloud before the first terminal stage starts.

## Commands

```bash
npm install                # Node 24; in a cloud session: export PATH=/opt/node24/bin:$PATH
npm run dev                # the creator on :3000
npm run lint               # eslint in every workspace, then the root files
npm run typecheck          # tsc --noEmit in every workspace, then the root files
npm run test               # vitest run, every workspace and the repo guards
npm run test:coverage
npm run build
npm run db:check           # checks the migration files against each other; needs no database
npm run db:generate        # writes a migration from the schema; needs no database
npm run db:migrate         # the engineer's: needs DATABASE_MIGRATE_URL
npm run db:seed            # the engineer's: placeholder price rows; needs DATABASE_URL
npm run trigger:dev        # the engineer's: needs a Trigger.dev login and TRIGGER_PROJECT_REF
npm run making -- <command> # the engineer's: tries the making job; needs DATABASE_URL, TRIGGER_SECRET_KEY, and the worker
npx vitest run <path>      # one file or folder
```

None of lint, typecheck, test, `db:check`, or build needs an environment value. Keep it so: `ci` and cloud sessions have none. To run the app against real services, copy `.env.example` to `apps/creator/.env.local`: Next.js reads env files from the app's folder, and `drizzle.config.ts` loads the same file.

## Rules

- **Providers behind interfaces.** Every external provider sits behind an interface, and only one implementation file imports the vendor's package. App code imports the `@swistory/shared/<subpath>` or `@swistory/story-engine` export. With no key set, the mock or recording implementation runs.
- **Env values** are read only in `packages/shared/lib/env` (and config files), on first use, never at import. Add a value to a schema there and to `.env.example`. Secrets only through env values, never in source.
- **Database.** Drizzle is the only way to query: `packages/shared/lib/db/index.ts`, `prepare: false` (the pooler's transaction mode, port 6543), `casing: 'snake_case'` there and in `drizzle.config.ts`. No Prisma, no raw SQL, no queries through the Supabase client. Migrations only through `drizzle-kit generate`; never run it for a schema you will not commit, and never hand-edit a table.
- **Sign in.** `@supabase/ssr` is imported only in `packages/shared/lib/auth`. Only grown-ups sign in. No child accounts, no child profiles, nothing a child types.
- **Theme.** Every colour, font, and radius is a `--swi-*` token in `packages/ui/styles/theme.css`. Components use the utilities (`bg-swi-*`, `text-swi-*`, `border-swi-*`, `rounded-swi-*`, `font-display`). No colour is written anywhere else, and no SwiVerse colour (`#0a0a12`, `#7c5cfc`, `#ec4899`) anywhere. Light theme only.
- **Components.** Plain named function components, exported by name; default exports only where Next.js needs them (`src/app`). Server components by default; `"use client"` only for state, effects, or GSAP. Merge classes with `cn()` from `@swistory/ui/lib/utils`. Shared components live in `packages/ui`.
- **GSAP** is for Read mode only, imported only through `@swistory/ui/lib/gsap`, and every animation asks `shouldSkipAnimations()` first.
- **Imports.** Workspace packages export TypeScript source through `package.json` `exports` (no build step); the app lists them in `transpilePackages`. Import across workspaces by package name, never by a relative path. Inside the creator app use the `@/` alias (`apps/creator/src`).
- **Tests** sit next to their source as `*.test.ts(x)`. Vitest globals are on. The default environment is `node`; a component or hook test starts with `/** @vitest-environment jsdom */`. Build test first. Repo-wide rules are held by the guards in `tests/`; when a guard fails, fix the code, not the guard.
- **Adding a workspace** (roadmap item 14 gives `apps/reader` its manifest) is the one time an item changes root files it does not own, each by the line the new workspace needs: a project in `vitest.config.mts`, the app's folder in `packages/config/eslint/index.js`, its name out of the placeholder list in `tests/vendors.test.ts`, and its context file into the list in `tests/docs.test.ts`.
- **Validate** every input at the boundary with Zod.
- **Do not loosen** lint, typecheck, or test settings to get green.
- **Approval.** A child never sees a page, picture, or video no adult approved. Editing an approved page unapproves it.
- **Prices.** Every price, pack size, credit cost, and free allowance is a row in the prices table with a placeholder value, never typed in code or copy.
- **Placeholder workspaces** (`apps/reader`, `packages/ads`, `packages/content-review`) have no manifest. `apps/reader` gets one in roadmap item 14; the others stay empty. There is no separate children's app: children read on swistories.com (`apps/reader`).

## Copy

- Say "create", "creator", "reader", "story book", "story plan". Never "user", "generate", "viewer", "AI art book", or "story prompt".
- No emojis in product UI. No Taglish; English only in the first release.
- No vendor or model name in product copy.
- Every button that spends credits names the amount and the kind.
- Bible verses come from the lookup, never from the model. A character-building story is never shown as a Bible story.

## Don't

- Don't add child accounts, child profiles, or anything that stores data about a child.
- Don't put ads, tracking, or a checkout where a child can reach it.
- Don't bring back a package the foundation removed (`tests/vendors.test.ts` lists them).
- Don't delete anything under `packages/shared/lib/db/`; the settings forbid it. Edit in place.
- Don't call a real provider from a cloud session.

## Agent skills

Committed in `.claude/skills/` as real copies, so cloud sessions load them from the clone (sources pinned in `skills-lock.json`).

- `ui-ux-pro-max` (nextlevelbuilder/ui-ux-pro-max-skill): a searchable UI and UX library run with Python 3. The `--swi-*` tokens and the rules in this file win over its suggestions; do not run its `--persist` here.

To add or update one: `npx skills add <owner/repo> --skill <name> -a claude-code -p -y --copy`, then commit.

## Context files

- [apps/creator/AGENTS.md](apps/creator/AGENTS.md): the creator app and the Trigger.dev tasks
- [packages/shared/AGENTS.md](packages/shared/AGENTS.md): env, sign in clients, email, database, storage
- [packages/story-engine/AGENTS.md](packages/story-engine/AGENTS.md): the book contract, providers, the book store, the sample book, the Bible lookup
- [packages/ui/AGENTS.md](packages/ui/AGENTS.md): the tokens, the components, the GSAP wrapper
- [packages/config/AGENTS.md](packages/config/AGENTS.md): the TypeScript presets and the ESLint config
