# @swistory/story-engine

## Overview

Everything about making a book: the book's shape, the provider boundary with a mock adapter for each capability, the book store, the sample book, the Bible lookup, the job stages, the downloads, the prompts, the real words, and the real pictures.

The design is `docs/superpowers/specs/2026-12-24-book-contract-design.md`.

## Who owns what

From `docs/superpowers/roadmap.md`. Folders are created by the item that owns them, beside `src/`. `@swistory/story-engine/<folder>` resolves to `<folder>/index.ts`, so an item needs no change to the manifest.

| Folder | Holds | Item |
|---|---|---|
| `contract/` | The book as Zod schemas and types, the age bands, a draft, a book as a screen sees it (`BookView`), every provider method's input and output | 2, fixed |
| `providers/` | The adapter interfaces, the registry, `recordedCall`, `readMadeFile`, the mocks | 2 |
| `store/` | The only code that turns rows into a book and back. `setChoices` saves over a draft's choices, and refuses a book past `draft`. `store/cards.ts` is the short read behind My books, with the idea each book came from. `store/making.ts` is what a job writes and no screen does: `lockBook`, `saveCharacterLook`, `saveRewrite`, `restPictures`. | 2, 3, 6, 8 |
| `sample/` | The sample book, its files, `makeSampleBook` | 2 |
| `bible/` | The Bible lookup: a written reference to the words of the WEB or the KJV | 5 |
| `stages/` | The making job: starting, running, cancelling, sweeping, and reading it. A job is a list of parts in `jobs.progress`. | 6 |
| `export/` | A download of an approved book: the PDF, the cover with or without its title, each page's picture. The title drawn on the cover, its fonts, and a try-out script. | 7 |
| `providers/anthropic/` | The real words: the adapters for the story plan and its idea helpers, the story, a rewrite, the check against the passage, and the safety check. `try-out/` tries them on a list of ideas. `picture-check.ts` is the safety check of a made picture (item 11). | 10, 11 |
| `prompts/` | What the words model is told: pure functions of a method's input | 10 |
| `providers/fal-image/` | The real pictures of characters, pages, and covers, on two models (`models.ts`). `try-out/` draws a few of each, and the sample of each style. | 11 |
| `styles/` | The words of each style, who is Jesus or God, and the three picture prompts: pure functions | 11 |
| `providers/fal-voice*` | | 12 |

`contract` and `sample/book` are plain data and Zod: safe in a browser bundle. `providers`, `store`, `stages`, `sample`, and `export` are for the server.

## Conventions

- The contract is fixed. An item that needs it changed stops and says so.
- A screen takes a `BookView`: `toBookView(book, urlFor)` for a real book, `withSampleFiles` for the sample. It never builds an address from a file key.
- A child is shown only a book from `getApprovedBook` or `listApprovedBooks`.
- `PROVIDER_<CAPABILITY>=<provider>:<model>` picks an adapter. Unset means the mock: sample files, no spend. A bad value is an error, never a quiet mock.
- A new adapter is its own file plus one line in the `PROVIDERS` table of `providers/build-adapter.ts`. Only that file imports its vendor's package.
- `PROVIDER_PICTURE` takes `fal:flux-3` or `fal:nano-banana-3` (the second only on the engineer's word), with `FAL_KEY` and a real bucket, since the service fetches the characters' pictures itself. `PROVIDER_PICTURE_CHECK=anthropic:claude-haiku-5-5` goes with it.
- `FLUX_3_USD_PER_PICTURE` in `providers/fal-image/models.ts` is blank until the engineer fills in the model's list price. Until then the flux-3 adapter refuses to build: the try-out script says so, but a job only shows `provider_problem`.
- An approval takes what the adult was shown: `approvePage(db, page.id, page)`, `approveCover(db, book.id, book)`, `approveAll(db, book.id, book)`. Pass what the screen had, never a fresh read, or the check means nothing. A `changed` error means show it again.
- A transaction that locks more than one row takes the account, then the book, then the job. Any other order can deadlock with a delete.
- Lock the account with `for("no key update")`, never `for("update")`: a run holds its book and then asks for a key share of the account through a foreign key, so the two would deadlock on a real Postgres. The test database has one connection and cannot show it; `stages/locks.test.ts` holds it.
- Every provider call goes through `recordedCall`, which writes its `provider_calls` row and its cost. In a stage, call it through `callProvider` (`stages/call.ts`), which first proves the job is still the run's.
- What a provider makes has a short-lived address. Read it with `readMadeFile`, put the bytes in the file store under `bookFileKey(...)`, and save the FileRef.
- A store write that replaces a file returns the files no longer used; the caller removes them after the write.
- Store functions do not ask who is calling. An app reads the book with `getBook(db, id, { ownerId })` first.
- Bible verses come from the lookup, never from a model, and no verse words are stored on a book.
- Ask `@swistory/story-engine/bible`: `lookUpPassage(reference, translation)`, or `lookUpClosingVerse` for the end page. `found: false` with a `reason` is an answer, not an error; show it. `absent` lists verses the passage skips because that Bible has no words for them.
- Ask `@swistory/story-engine/export` for a download: `makeBookPdf`, `makeCoverPicture`, `makePagePicture`, or `drawCoverTitle` for a cover nobody has approved yet. A `DownloadError` names the part a grown-up knows, never a file key.
- The first three check the approval when they run. A route still reads the book for its owner first.
- A download is made when asked for and nothing is stored.
- The cover's title is drawn by `drawCoverTitle`, never in the browser, so what the grown-up approves is what prints.
- `stages/` never imports Trigger.dev and never reads env: the app gives it the database, files, adapters, credits, and background runs (`stages/deps.ts`).
- A change to a job that exists goes through `changeJob` (`changeAsRun` for the run that owns it), which locks the book, then the job. A job ends only through `endJob`, or `endJobIn` for a caller that already holds the locks.
- No transaction is open while a provider or the file store works. Inside one, use only its `tx`: on the test database, using the outer `db` there hangs for ever.
- A real adapter (items 10 to 12) changes no stage. The one exception is the owner's settings, which `stages/owner-settings.ts` reads for each try: the church goes on the story and the rewrite, and how Jesus is shown on the story and every picture. With `not-drawn`, no reference picture of him is sent. The church never goes to a picture method. Item 13 replaces `noCredits` with real `Credits`, in the app's `src/server/making.ts` and `src/trigger/worker.ts`; both of its calls run inside the job's transaction, with the account already locked.
- A job's `failure_message`, a stage's `output`, and the logs hold ids, codes, counts, and times only: never a provider's or the database's message, and never words of a book or an address.
- Only `providers/anthropic/client.ts` imports `@anthropic-ai/sdk`. The adapters take its one function, `Ask`, so a test passes recorded answers (`providers/anthropic/testing.ts`).
- Only `providers/fal-image/client.ts` imports `@fal-ai/client`. The adapter takes its one function, `Draw`, so a test passes recorded answers (`providers/fal-image/testing.ts`).
- A method of these adapters asks through `askUntilFits` (`providers/anthropic/fit.ts`): one repair round, never a third try, and the cost of both.
- A new adapter method calls `ask` or `draw` only inside `withinTime` (`providers/within-time.ts`), and passes its signal on.
- A Bible reference from the model goes through `proveReference` (`providers/anthropic/references.ts`): it is real only when both Bibles have it.
- A prompt and a recorded answer hold references, never verse words. The passage's words come from the lookup, as the method's input.
- What a grown-up typed, the passage, and a book's pages go into a prompt only through `typed()` (`prompts/shared.ts`), so none of it can close its block.
- To add a words model, give it a line with its price in `providers/anthropic/models.ts`: that table is both the list of models and the cost table. Every request sends a shape and an effort, and no sampling or thinking setting, so the model has to take that.

## Gotchas

- An edit the store calls a change clears that page's or the cover's approval and moves an approved book back to `in_review`. Never write to these tables around the store.
- `saveNarration` takes the words the voice read. If the page has changed since, the narration is saved as stale.
- The sample's files are found by looking up from the working folder. A deployment that serves them has to carry `packages/story-engine/sample/files` along (`outputFileTracingIncludes` on Vercel, the `sample-files` step in `trigger.config.ts` on Trigger.dev). Keep the `turbopackIgnore` comments in `sample/sample-files.ts`: without them a build traces the whole repo.
- The sample narration is a real recording (made once, 2026-12-25). Its word timings are in `sample/book/narration.json`; a change to a page's words needs that page recorded again.
- A paid call that ends in an error records no cost: `recordedCall` writes it only when the method returns.
- A call's row can change while the provider works. `recordedCall` puts no words back into a row that deleting an account emptied, and leaves a row that its job's end closed as it is, adding only the cost.
- A cloud session never calls a real provider. Real runs are the engineer's, in item 15.
- Never edit `bible/text/` by hand: `bible/make/` writes it from the zips in `bible/source/`, and a test compares the two. Only `bible/text/load.ts` may import a book's file, so that a book loads only when it is asked for.
- Never edit `export/fonts/font-files.ts` by hand: `export/fonts/write-fonts.ts` makes it from the `.woff` files beside it.
- PDFKit reads only the static `.woff` fonts. It throws on a `.woff2`.
- `pdfkit` and `@napi-rs/canvas` must stay outside a Next.js bundle: an app that asks for a download lists both in `serverExternalPackages`.
- The canvas decoder draws part of a cut picture and says nothing. Open a picture only with `readPicture` or `openPicture` (`export/pictures.ts`), which check that the file is whole.

## Commands

```bash
npx vitest run packages/story-engine        # from the repo root
npx tsx packages/story-engine/bible/make/write-text.ts   # writes bible/text again from the zips
npx tsx packages/story-engine/export/fonts/write-fonts.ts                  # writes export/fonts/font-files.ts again
npx tsx packages/story-engine/export/try-out/write-downloads.ts <folder>   # every download of the sample, to look at
# The engineer's: tries the real words. Real, paid calls; needs ANTHROPIC_API_KEY.
npx tsx --env-file=apps/creator/.env.local packages/story-engine/providers/anthropic/try-out/write-words.ts <folder> [model]
# The engineer's: tries the real pictures. Real, paid calls; needs FAL_KEY, ANTHROPIC_API_KEY, and the
# flux-3 price. --samples draws only the picture of each style, for apps/creator/public/styles.
npx tsx --env-file=apps/creator/.env.local packages/story-engine/providers/fal-image/try-out/draw-pictures.ts <folder> [model] [--samples]
```
