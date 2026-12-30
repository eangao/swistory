# apps/creator

## Overview

creator.swistories.com: where a parent, teacher, or children's ministry leader turns an idea into a checked story book. A Next.js App Router app. It also holds the Trigger.dev tasks, which run on the worker, not on Vercel.

It has the landing page, sign in, consent, My books, Settings, the terms and the privacy notice, the sample book, and a simple reader for an approved book (roadmap item 3). `/create` takes a grown-up from an idea to a story plan they can edit, a draft that saves itself, and the start of a book (item 8). `/books/[bookId]` shows the book being made and then its review, with the cover, the characters, and share and downloads beside it (item 9). Item 13 adds the credits.

## Key files

| File | Owns |
|---|---|
| `src/app/layout.tsx` | The root layout: Baloo 2 and Nunito through `next/font/local` from the files in `packages/ui/fonts`, as the `--font-baloo` and `--font-nunito` variables the theme reads |
| `src/app/page.tsx` | The landing page, the only page search engines may list. Its sample card reads `sampleBook`. |
| `src/app/(creator)/` | The signed in pages: My books, Create, Settings, and the screens of one book |
| `src/app/(creator)/books/[bookId]/` | The screens of one book: the making screen or review, `cover/`, `characters/`, `share/`, and the `download/` route. A draft goes to Create; `cover`, `characters`, and `share` open only for a book that is ready to check or approved. |
| `src/app/sample/`, `src/app/sample-files/`, `src/app/books/[bookId]/read/` | The public sample, its files, and the reader for the grown-up's own approved book. Both pages render `ReadMode` from `@swistory/ui/read-mode` and hand it only what `toReadBook` returns, never a `BookView`, and the closing verse's words when the lookup has them. A real book's files are signed for `READING_SECONDS` (12 hours), because Read mode cannot ask for new addresses. The sample file route serves parts of a file, which Safari needs to play sound. |
| `src/proxy.ts` | Next 16's name for middleware. Renews the sign in, and sends a signed out visit to `/sign-in?next=...` unless the path is in `src/server/public-paths.ts`. |
| `src/server/gate.ts` | `requireAccount()` (signed in and agreed to the current terms) and `getAccount()` (signed in only) |
| `src/server/safe-next.ts`, `src/server/go-to.ts` | The only way an address from outside becomes a redirect |
| `src/server/*-actions.ts` | The server actions, one file per subject |
| `src/server/making.ts` | The making job as the screens call it: the starts, `cancelMaking`, `getMaking`, `getOpenParts`. Each checks that the book is the account's; who is asking is the page's or the action's to check. |
| `src/server/plan.ts`, `src/server/drafts.ts` | What the Create screen's actions (`create-actions.ts`) do: writing a story plan and ideas; saving, opening, starting, and deleting a draft. Every Bible reference is proved by the lookup here. |
| `src/server/book-costs.ts` | The price rows the screens show |
| `src/server/book-shown.ts` | `readShown`, the one read behind every screen of a book |
| `src/server/closing-verse.ts` | `closingVerseOf`, by itself so that the public sample takes in nothing of the database |
| `src/server/book-work.ts`, `approvals.ts`, `book-edits.ts`, `cover-title.ts`, `downloads.ts` (all in `src/server/`) | What the screens of a book do: starting, stopping, and deleting; approving; changes by hand; drawing the title on the cover; one download. Their actions are `book-actions.ts` and `book-edit-actions.ts`, but a download has the `download/` route and no action. |
| `src/lib/create-state.ts` | The rules of the Create screen as one pure reducer, and the shapes of the answers it takes |
| `src/lib/book-shown.ts`, `making-words.ts`, `review-rules.ts` (all in `src/lib/`) | What a book's state shows and what its buttons say, as pure functions |
| `src/components/book/` | The screens of one book, each on `use-book.ts`. `use-press.ts` and `use-send.ts` are a button that changes the book, `use-kept-changes.ts` what is typed and not saved. |
| `src/components/church-setting.tsx`, `src/lib/church-choices.ts` | The church in Settings: the named churches, and the box for another |
| `src/lib/idea-choices.ts` | The chips of the idea helpers |
| `src/server/style-pictures.ts`, `public/styles/` | The picture on a style's tile: a file named `<style id>.webp` in the folder is all a sample needs. A style with none keeps the stand-in tile. `next.config.ts` carries the files along for `/create`. |
| `src/components/create/` | The Create screen: `create-screen.tsx` joins the reducer, the saving (`use-draft-saver.ts`), and the parts. `idea-helpers.tsx` holds "Inspire me" and the chips; `jesus-line.tsx` says on a Bible story how Jesus is shown. |
| `src/components/use-ask.ts` | How a client component calls a server action whose answer may take long |
| `src/server/delete-account-actions.ts` | Deleting an account: every refusal comes before the first removal, the text in its `provider_calls` rows is emptied before its books go, and the sign in record goes last |
| `src/app/consent/delete/` | The same delete panel for somebody who has not accepted the current terms, and so cannot open Settings |
| `src/components/creator-shell.tsx` | The header: both balances, the menu, and the four steps when a page passes `step` |
| `src/lib/setting-choices.ts` | The voices and the ways to show Jesus. The voices are empty, so Settings hides that section until item 12 adds its lines. |
| `src/lib/legal-text.tsx` | The words of the terms and the privacy notice. A change to them needs a new version in `@swistory/shared/legal`, which asks everybody again. |
| `src/testing/` | Test helpers: a redirect a test can read, a test database behind `getDb()`, the reader of pages and actions for the gate check, whole books and jobs (`books.ts`), a book as a screen is given it (`shown.ts`), stand-ins for the book actions (`book-actions.ts`), and pictures that load (`pictures.ts`) |
| `src/app/globals.css` | Imports Tailwind, `tw-animate-css`, shadcn's layer, and the theme from `@swistory/ui`; tells Tailwind to scan `packages/ui`. No values of its own. |
| `src/trigger/` | The Trigger.dev tasks: `make-book.ts`, `make-part.ts`, `sweep-jobs.ts` (every 5 minutes), and `ping.ts`. Beside them, `worker.ts` is what the worker gives the stages, and `runs.ts` starts, cancels, and looks at runs, for the tasks and for the app. |
| `src/scripts/making.ts` | `npm run making`: tries the making job from a terminal |
| `trigger.config.ts` | Task folder, retries, ffmpeg and the sample's files on the worker; the project comes from `TRIGGER_PROJECT_REF`. The worker's process is kept between runs, so nothing of one run may be kept at module level. |
| `next.config.ts` | Typed routes, `transpilePackages`, `serverExternalPackages`, Turbopack pinned to the monorepo root. Reads no env value. |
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
- A screen of a book is given one `BookShown` by `readShown` and holds it with `useBook`, which reads it again while a job is open. It reads its first value once, so give it no `key` made from the book.
- A client component takes at run time from the packages only `@swistory/story-engine/contract`, `@swistory/shared/db/values`, `@swistory/shared/db/account-settings`, and `@swistory/ui`; from the store, the stages, and `@/server` only types and actions.
- A button that changes a book goes through `useSend` or `usePress`: the book is read again before the answer is said. Delete does not (`delete-book.tsx`): after it there is no book to read.
- The approval of a page or the cover waits until the picture that is shown has loaded. A test of a screen calls `picturesLoad()` (`src/testing/pictures.ts`), since jsdom loads none.
- An approval sends what the screen was showing, never a fresh read. A cover is never approved without its picture with the title on it.
- No job draws that picture: the app does (`cover-title.ts`), when a screen of the book asks, never while a page loads.
- A change by hand is checked for safety with no transaction open, then saved in one transaction: lock the book, look for an open job that holds the part, write.
- A press that spends credits sends the price its button showed. The server works the price out again and starts nothing when the two differ.
- A newer read of the book never writes over words that are typed and not saved.
- A stopped book is stored as `failed`: only `getMaking` says `stopped`.
- A button that can go off, or go away, while it has focus uses `useKeepsFocus` or `useFocusAfter`.
- The family's church is the account's setting and goes to the calls that write. The Create actions drop a `church` sent by the browser.
- A typed church is checked for safety before it is saved, outside the transaction. When the check fails or refuses, the old setting stays. The named churches are our own words and are not checked.
- A page whose actions can be slow exports `maxDuration`.
- `buttonVariants({ className })` only joins the classes. To change a button's look on a link, use `cn(buttonVariants({ ... }), "...")`.

## Gotchas

- `pdfkit` and `@napi-rs/canvas` are loaded by Node as they are (`serverExternalPackages`): bundled, the downloads and the cover's title do not work.
- The download route answers in pieces: the hosting refuses a plain answer over 4.5 MB.
- The build must work with no env values: do not read env in `next.config.ts`, at module top level, or in anything the root layout imports. Read through `@swistory/shared/env` inside the function that needs the value.
- With no Supabase values the app runs signed out: the public pages work, and sign in says it is not set up.
- Every project on `localhost` shares its cookies. With a few Supabase projects signed in, they pass Node's 16 KB header limit and the page fails with a 431 that the app never logs. Start it with `NODE_OPTIONS=--max-http-header-size=65536`. Signing out clears every `sb-` cookie, so it also signs out the other local projects.
- With no `SUPABASE_SECRET_KEY` deleting an account is switched off and removes nothing.
- The sample's files are read at run time, so `next.config.ts` names them in `outputFileTracingIncludes`. Moving the route or the files needs that line changed.
- Trigger.dev finds every file in `src/trigger` except tests. A helper that is not a task still gets bundled for the worker, so keep browser-only code out of that folder.
- No file in `src/trigger` may import `server-only`, itself or through another: the worker does not run with the `react-server` condition, so it throws there.
- With no `TRIGGER_SECRET_KEY` (`triggerConfigured()`), every start is refused with `not_switched_on`.
- A component test needs `/** @vitest-environment jsdom */` on its first line.
