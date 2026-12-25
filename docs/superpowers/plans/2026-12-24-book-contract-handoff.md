# The book contract: handoff to the terminal session

Written 2026-12-24 by the cloud session that built roadmap item 2 on `feat/book-contract`. No PR is open.

Design: `docs/superpowers/specs/2026-12-24-book-contract-design.md`. Plan: `docs/superpowers/plans/2026-12-24-book-contract.md`.

The design could be built as written. Nothing in it had to change.

## What was built

- **The contract** (`packages/story-engine/contract`): the book, page, character, cover, narration, tap target, draft, and `BookView` as Zod schemas and types, the age bands, and every provider method's input and output.
- **The tables** (`packages/shared/lib/db`): 14 tables for all of Release 1 in one migration, row level security on each with no policy; the fixed values; the price codes with placeholder rows (`npm run db:seed`); a test database that runs inside the test (`createTestDb`).
- **Env and files**: `storageEnv()`, `providerEnv()`, and the `FileStore` with a memory store and an R2 store.
- **The provider boundary** (`packages/story-engine/providers`): eight adapter interfaces, the registry, a mock for each, `recordedCall`, and `readMadeFile`.
- **The book store** (`packages/story-engine/store`): the only code that turns rows into a book and back, with the approval rules.
- **The sample book** (`packages/story-engine/sample`): the shepherd story and a character-building story, nine placeholder pictures, six silent placeholder recordings with made-up timings, `makeSampleBook`, and a longest page for layout checks.

**Root files touched:** `package.json` (the `db:seed` line), `package-lock.json`, `.env.example`, and `tests/env-access.test.ts` (the exception for the old `r2.ts` is gone, so the guard is stricter).

**Left out, as the design says:** any screen, any task, any real adapter, the real voice.

## The migration

`packages/shared/lib/db/migrations/0000_book_contract.sql`. It has not been applied to dev or prod. It needs Supabase's `auth.users` to exist.

## New env names

`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` (all four or none), and `PROVIDER_STORY_PLAN`, `PROVIDER_STORY`, `PROVIDER_REWRITE`, `PROVIDER_FAITHFULNESS`, `PROVIDER_PICTURE`, `PROVIDER_PICTURE_CHECK`, `PROVIDER_VOICE`, `PROVIDER_SCREEN` (each optional; unset means the mock).

## Every call the session made itself

1. `closingVerseRef` on a character-building story is required *once the story is written* (the book has pages), like the title, characters, and questions. Section 6 says "required", but section 9's `createBook` has none to save: the draft brings it.
2. New tables get new files named after them. The seven old schema files are left with a comment and no table.
3. `books` has both `cover_approved_at` (the cover) and `approved_at` (the book).
4. The last approval on an `in_review` book moves it to `approved`. During `making` a page can be approved but the book stays `making`.
5. `setBookState` allows only the moves section 9 lists (plus staying put) and refuses the rest.
6. Store writes that replace a file return the FileRefs no longer used; the caller removes them from the file store after the write.
7. A new title or new cover art clears `titled`, because the drawn title or the art under it is now wrong.
8. Two more store functions, `setCoverArtState` and `setCharacterReferenceState`: without them a stage cannot record a failed or blocked cover or reference.
9. `saveNarration` takes `text`, the words the voice read.
10. `toBookView` is async, since signing an address is.
11. `makeSampleBook` ends in `in_review`: no adult has approved it. Call `approveAll` for an approved one.
12. The mock `writePlan` answers `no_match` for "dragon" only on a Bible story; `no_match` means "fits no passage".
13. An adapter also carries `capability`, so `recordedCall` can write the row by itself.
14. A picture sent to a provider is `{ url, mimeType }`; the caller signs the address with the file store.
15. `recordedCall` given a `jobId` opens a call only while that job is `running`; otherwise `job_ended` and no row.
16. Text length limits (contract/limits), `radius` above 0, hashes are SHA-256.
17. `sample/book/` is data only and safe in a browser bundle; `sample/` also reads files and is for the server.
18. Sample files are found by walking up from the working folder to `packages/story-engine/sample/files`, since a bundled app has no source folder beside it.
19. The placeholder narration is MP3, because the real voice most likely comes back as MP3 and must replace the files without a code change.
20. The price seed runs as `npm run db:seed`.
21. `drizzle-orm` becomes a dependency of story-engine: the store writes queries.

Made while building:

22. `approvePage`, `approveCover`, and `approveAll` take what the adult saw as a last argument, and refuse with `changed` when it differs. Without it, a picture saved by a job between the look and the press would be approved unseen. The design's table does not show this argument; item 9 has to pass it.
23. `getApprovedBook` gives the characters without their reference pictures (`reference` is null), because no adult approves those.
24. A narration of old words that arrives late does not replace a fresh one; it comes back as the file no longer used.
25. `getBook` with an `ownerId` that is undefined answers null, never somebody's book.
26. `getBook` and `getApprovedBook` answer null for an id that is not a uuid, instead of a database error.
27. A change of spaces only does not make a narration stale.
28. `listBooks` also gives the page count, the number of approved pages, and when the book last changed.
29. A tap spot's radius is a fraction of the picture's width.
30. The seven old schema files hold only a comment. The settings forbid deleting them from a session; the engineer may.

## Checks

Run on Node 24 in the cloud session:

- `npm run lint`, `typecheck`, `test`, `db:check`, and `build`: all pass on the final code (411 tests). They also passed after a clean `npm ci`, just before the review fixes; no dependency changed since. A second `db:generate` finds nothing to change.
- A throwaway local Postgres 16, over postgres.js: the migration, `db:seed` twice, two sample books made at once, approvals and reads at once, and a delete. All as expected.
- A throwaway Next.js route that imports `contract`, `sample/book`, `sample`, and `store`: it builds and runs, and reads a sample picture.
- A fresh reviewer read the whole branch. Six findings were fixed, each with a test that failed first: approving what was not seen, reference pictures in an approved book, signed addresses in other forms reaching `provider_calls`, a deadlock between deleting a book and a running call (27 of 40 deletes failed before the fix, none after, on the local Postgres), a missing owner id reading anyone's book, and a late narration.

**Left as they are, small:**

- A draft about another passage is saved without complaint: `saveStory` checks the kind, not the reference or the value. Item 10 should compare them.
- The faithfulness list stays when a page's words are changed, so it can describe old words. Item 9 decides what to show.
- A book whose every part was approved while it was still `making` stays `in_review` when the job ends, until `approveAll` or `setBookState` moves it. Items 6 and 9.
- When `deleteBook` cannot remove a file, its error does not name the file.
- A provider call that was charged for but gave an answer that does not parse keeps its estimate and no cost. A spending cap should count the estimate then.
- A misspelled name such as `PROVIDER_PICTURES` is not noticed, and the mock runs. A misspelled value is an error.

## What the terminal session did (2026-12-25)

- Applied the migration to dev (not prod) and read back 14 tables, each with row level security on and no policy. The public key is refused on the three tables tried. The 12 price rows are in; a second seed changed nothing.
- Put, read, and removed a file in the dev R2 bucket. An address with no signature is refused.
- Recorded the six pages in one voice for about 0.05 USD. The files and timings replace the silent ones.
- Made the sample book in dev through the mocks, read it back in the book's shape, and read all 15 files back from R2. It took 44 seconds from the engineer's computer, nearly all of it one call after another to dev and R2.
- Fixed one thing: on Windows the tests ran past their time limit, since each file started a fresh database. `lib/db/testing-setup.ts` now migrates one per run and each file loads a copy. This adds a line to `vitest.config.mts`.

## Terminal list

1. Apply the migration to dev on the engineer's yes (`npm run db:migrate`), and read the 14 tables back. Check that row level security is on for each.
2. Run `npm run db:seed`. It should say that every one of the 12 price codes has a row. Running it twice is safe.
3. Set the dev R2 values, put a file, and read it back. Do this before step 4: with no R2 values the sample's files go to a store in memory and are lost when the script ends, while the rows stay.
4. Make the sample book in the dev database. The owner must already be in Supabase Auth. Save this as `packages/story-engine/try.mts`, run it, and remove it. Do not commit it.

   ```ts
   import { getDb } from "@swistory/shared/db";
   import { getFileStore } from "@swistory/shared/storage";
   import { makeSampleBook } from "./sample";
   import { ensureAccount } from "./store";

   const [id, email] = process.argv.slice(2);
   const db = getDb();
   await ensureAccount(db, { id: id!, email: email! });
   console.log(await makeSampleBook(db, getFileStore(), id!));
   await db.$client.end();
   ```

   ```bash
   npx tsx --env-file=apps/creator/.env.local packages/story-engine/try.mts <auth-id> <email>
   ```

5. Make the real narration, on the engineer's yes and under a small limit (the design, section 13, step 3). Replace `page-1.mp3` to `page-6.mp3` in `packages/story-engine/sample/files`, and `packages/story-engine/sample/book/narration.json`. Keep it MP3. A test checks that the timings fit the words.
6. The engineer reads the sample story against Luke 15:3-7, looks at the nine pictures, and plays the narration while watching the timings.
7. This item has no screen, so the browser walk is only that the placeholder page still opens.

## What the session could not see

- The real dev database, Supabase, R2, or any real provider.
- The app on a deployment.
- The Windows computer.

## For later items

- **Items 3 and 14:** a Vercel deployment that serves the sample's files needs `outputFileTracingIncludes` for `packages/story-engine/sample/files`. `turbo.json` does not list the new `R2_*` and `PROVIDER_*` names in `globalEnv` yet. Neither file is item 2's. The creator app imports `@swistory/story-engine` without being told to transpile it (tried in a throwaway route); adding it to `transpilePackages` matches the other packages.
- **Item 14:** a `BookView` also holds the idea, the story plan, and the owner's id. Leave them out of what is sent to a child's browser.
- **Item 6:** the worker's deployment needs the sample's files too, for the mocks. A cancelled first job has no way back to `draft`: use `failed`. A book deleted while its job runs can leave a file behind.
- **Item 3, or the engineer:** the design keeps `provider_calls` rows after an account is deleted, and a row's `request` can hold the idea the grown-up typed. Decide whether deleting an account also clears it.
- **Items 10 to 12:** a new adapter is its own file plus one line in `packages/story-engine/providers/build-adapter.ts`.
