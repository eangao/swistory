# apps/creator

## Overview

creator.swistories.com: where a parent, teacher, or children's ministry leader turns an idea into a checked story book. A Next.js App Router app. It also holds the Trigger.dev tasks, which run on the worker, not on Vercel.

It has the landing page, sign in, consent, My books, Settings, the terms and the privacy notice, the sample book, and a simple reader for an approved book (roadmap item 3). `/create` takes a grown-up from an idea to a story plan they can edit, a draft that saves itself, and the start of a book (item 8). `/books/[bookId]` is a placeholder: item 9 replaces it. It has the making job's tasks and the functions the screens will call; item 13 adds the credits.

## Key files

| File | Owns |
|---|---|
| `src/app/layout.tsx` | The root layout: Baloo 2 and Nunito through `next/font/local` from the files in `packages/ui/fonts`, as the `--font-baloo` and `--font-nunito` variables the theme reads |
| `src/app/page.tsx` | The landing page, the only page search engines may list. Its sample card reads `sampleBook`. |
| `src/app/(creator)/` | The signed in pages: My books, Create, Settings, and the placeholder for one book |
| `src/app/sample/`, `src/app/sample-files/`, `src/app/books/[bookId]/read/` | The public sample, its files, and the reader for the grown-up's own approved book. Both pages render `ReadMode` from `@swistory/ui/read-mode` and hand it only what `toReadBook` returns, never a `BookView`. A real book's files are signed for `READING_SECONDS` (12 hours), because Read mode cannot ask for new addresses. The sample file route serves parts of a file, which Safari needs to play sound. |
| `src/proxy.ts` | Next 16's name for middleware. Renews the sign in, and sends a signed out visit to `/sign-in?next=...` unless the path is in `src/server/public-paths.ts`. |
| `src/server/gate.ts` | `requireAccount()` (signed in and agreed to the current terms) and `getAccount()` (signed in only) |
| `src/server/safe-next.ts`, `src/server/go-to.ts` | The only way an address from outside becomes a redirect |
| `src/server/*-actions.ts` | The server actions, one file per subject |
| `src/server/making.ts` | The making job as the screens call it: the starts, `cancelMaking`, `getMaking`, `getOpenParts`. Each checks that the book is the account's; who is asking is the page's or the action's to check. |
| `src/server/plan.ts`, `src/server/drafts.ts`, `src/server/book-costs.ts` | What the Create screen's actions (`create-actions.ts`) do: writing a story plan and ideas; saving, opening, starting, and deleting a draft; what each length costs. Every Bible reference is proved by the lookup here. |
| `src/lib/create-state.ts` | The rules of the Create screen as one pure reducer, and the shapes of the answers it takes |
| `src/lib/idea-choices.ts`, `src/lib/style-pictures.ts` | The chips of the idea helpers; the picture on a style's tile (none until item 11) |
| `src/components/create/` | The Create screen: `create-screen.tsx` joins the reducer, the saving (`use-draft-saver.ts`), and the parts. `idea-helpers.tsx` holds "Inspire me" and the chips. |
| `src/components/use-ask.ts` | How a client component calls a server action whose answer may take long |
| `src/server/delete-account-actions.ts` | Deleting an account: every refusal comes before the first removal, the text in its `provider_calls` rows is emptied before its books go, and the sign in record goes last |
| `src/app/consent/delete/` | The same delete panel for somebody who has not accepted the current terms, and so cannot open Settings |
| `src/components/creator-shell.tsx` | The header: both balances, the menu, and the four steps when a page passes `step` |
| `src/lib/setting-choices.ts` | The voices and the ways to show Jesus. Empty, so Settings hides both sections until items 12 and 11 add their lines. |
| `src/lib/legal-text.tsx` | The words of the terms and the privacy notice. A change to them needs a new version in `@swistory/shared/legal`, which asks everybody again. |
| `src/testing/` | Test helpers: a redirect a test can read, a test database behind `getDb()`, and the reader of pages and actions for the gate check |
| `src/app/globals.css` | Imports Tailwind, `tw-animate-css`, shadcn's layer, and the theme from `@swistory/ui`; tells Tailwind to scan `packages/ui`. No values of its own. |
| `src/trigger/` | The Trigger.dev tasks: `make-book.ts`, `make-part.ts`, `sweep-jobs.ts` (every 5 minutes), and `ping.ts`. Beside them, `worker.ts` is what the worker gives the stages, and `runs.ts` starts, cancels, and looks at runs, for the tasks and for the app. |
| `src/scripts/making.ts` | `npm run making`: tries the making job before it has a screen |
| `trigger.config.ts` | Task folder, retries, ffmpeg and the sample's files on the worker; the project comes from `TRIGGER_PROJECT_REF`. The worker's process is kept between runs, so nothing of one run may be kept at module level. |
| `next.config.ts` | Typed routes, `transpilePackages`, Turbopack pinned to the monorepo root. Reads no env value. |
| `components.json` | shadcn `base-nova`, pointing at `@swistory/ui` |

## Commands

```bash
npm run dev --workspace @swistory/creator         # next dev on :3000
npm run build --workspace @swistory/creator
npm run typecheck --workspace @swistory/creator   # next typegen, then tsc
npx vitest run apps/creator                       # from the repo root
npm run making -- <command>                       # from the repo root; no command lists them
```

## Conventions

- Everything is under `src/`. Import inside the app through `@/` (maps to `src/`), and from the packages by name: `@swistory/ui/components/button`, `@swistory/shared/env`.
- Dynamic route params are a `Promise` in Next 16: `const { id } = await params`.
- Pages are server components by default. A component used by both apps belongs in `packages/ui`; one only this app uses goes in `src/components/`.
- Style with the token utilities only (`bg-swi-*`, `text-swi-*`, `border-swi-*`, `rounded-swi-*`, `font-display`). A bare number such as a size may be an arbitrary value; a colour never.
- Controls are at least `min-h-swi-touch` (44px). Build every screen for a phone first; most parents are on one.
- A link to a page that does not exist fails typecheck (typed routes). Add the page first.
- Every page, route method, and server action awaits `requireAccount()` or `getAccount()` itself. The proxy is not enough. `src/server/gate-coverage.test.ts` fails when one does not; a public one goes in its list with a reason.
- `goTo()` works by throwing. Never call it inside a `try` that catches everything.
- A database error's message quotes the values of the query. Log only `errorCodes(error)[0]`.
- React empties a `<form action={...}>` after the action. A form with controlled fields sends from `onSubmit` in `startTransition` (see `src/components/consent-form.tsx`).
- Call a server action whose answer may take long through `useAsk()` (`src/components/use-ask.ts`), never awaited inside a transition: React would hold every link on the page until the answer. Expect the answer late, and decide which changes make it useless: a change of the kind of story drops a plan or an idea, a change of the age does not. A late answer never takes focus from where the grown-up now works.
- Saving a draft renders `/create` again while the grown-up types. So `CreateScreen` reads `draft` once and has no `key` made from it: a new key would throw away what was typed since.
- A live region (`role="status"`) is on the page before its text, empty and `sr-only` until then. Some screen readers skip one that arrives with its words.
- `buttonVariants({ className })` only joins the classes. To change a button's look on a link, use `cn(buttonVariants({ ... }), "...")`.

## Gotchas

- The build must work with no env values: do not read env in `next.config.ts`, at module top level, or in anything the root layout imports. Read through `@swistory/shared/env` inside the function that needs the value.
- With no Supabase values the app runs signed out: the public pages work, and sign in says it is not set up.
- Every project on `localhost` shares its cookies. With a few Supabase projects signed in, they pass Node's 16 KB header limit and the page fails with a 431 that the app never logs. Start it with `NODE_OPTIONS=--max-http-header-size=65536`. Signing out clears every `sb-` cookie, so it also signs out the other local projects.
- With no `SUPABASE_SECRET_KEY` deleting an account is switched off and removes nothing.
- The sample's files are read at run time, so `next.config.ts` names them in `outputFileTracingIncludes`. Moving the route or the files needs that line changed.
- Trigger.dev finds every file in `src/trigger` except tests. A helper that is not a task still gets bundled for the worker, so keep browser-only code out of that folder.
- No file in `src/trigger` may import `server-only`, itself or through another: the worker does not run with the `react-server` condition, so it throws there.
- With no `TRIGGER_SECRET_KEY` (`triggerConfigured()`), every start is refused with `not_switched_on`.
- A component test needs `/** @vitest-environment jsdom */` on its first line.
