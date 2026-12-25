# Book Contract Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Fix the shapes every later item builds against: the book, the Release 1 tables, the provider boundary with its mocks, the file and book stores, and one sample book.

**Architecture:** Fixed value lists and Drizzle tables live in `packages/shared/lib/db`; the book's Zod shape lives in `packages/story-engine/contract`; the book store is the only code between them. Provider methods are described once as a table of input and output schemas, and the adapter types, the mocks, and the recorded call are all derived from it. Tests run on an in-process Postgres (PGlite) with the generated migration applied.

**Tech Stack:** Zod 4, Drizzle ORM 0.45 and drizzle-kit 0.31, PGlite (dev only), the AWS S3 client for R2, Vitest 4, Node 24.

**Spec:** `docs/superpowers/specs/2026-12-24-book-contract-design.md` (the sections named below are its sections).

## Global Constraints

- Node 24: `export PATH=/opt/node24/bin:$PATH`. No environment value is needed by lint, typecheck, test, `db:check`, or build.
- Nothing under `packages/shared/lib/db/` is deleted. The migration is only ever written by `npm run db:generate`; before it is pushed it may be made again, never edited.
- Every query goes through Drizzle's builder. `sql` appears only in check constraints and partial indexes (and in the test helper's set up).
- `process.env` is read only in `packages/shared/lib/env`. An error names a variable, never its value.
- No price, cost, or allowance in code: the seed writes 1 everywhere.
- No verse words in a book, a draft, or the sample. No field about a child.
- Mock providers only. Only `r2.ts` imports the S3 packages.
- Copy in the sample and the names: no emojis, never "user", "generate", or "viewer".
- Commit as `Elmar A. Angao`, scope `book-contract`.
- Folders used from outside are imported as `@swistory/story-engine/<folder>` or a `@swistory/shared/<subpath>` export.

## Review Focus

1. **The words change while their narration is being made.** Expected: the narration is stale when saved, not marked fresh. Pinned in Task 6: `saveNarration` takes the words it was made from.
2. **A retry of the story stage on a book that already has pages and pictures.** Expected: the old pages go, nothing stays approved, and the caller learns which files are now unused. Pinned in Task 6.
3. **A signed address in a provider's input or error message.** Expected: it never reaches a `provider_calls` row, and the input's hash does not change with the signature. Pinned in Task 5.
4. **A half-set group of R2 values, or a typo in `PROVIDER_*`.** Expected: an error naming the variable, never a quiet fall back to the memory store or the mock. Pinned in Tasks 3 and 4.
5. **Reading a book while a job writes it.** Expected: one consistent book, never a mix that fails to parse. `getBook` is one SQL statement; every write locks the book's row first. Pinned in Task 6 by a test that counts statements.

## Calls made by the builder

Each is **(my call)** and goes in the handoff file.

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

Added after the final review:

22. `approvePage`, `approveCover`, and `approveAll` take what the adult saw and refuse with `changed` when it differs.
23. `getApprovedBook` gives the characters without their reference pictures, which no adult approves.
24. A narration of old words that arrives late does not replace a fresh one.

---

### Task 1: Values, tables, the migration, and the test database

**Files:**
- Create: `packages/shared/lib/db/values.ts`, `account-settings.ts`, `testing.ts`; `schema/{columns,accounts,books,jobs,provider-calls,ledger,prices,orders,links}.ts`; the generated migration
- Modify: `schema/index.ts`, the seven old schema files (comment only), `lib/db/index.ts`, `packages/shared/package.json` (exports, PGlite as a dev dependency)
- Test: `packages/shared/lib/db/{values,schema,account-settings}.test.ts`

**Interfaces:**
- Produces from `@swistory/shared/db/values`: one Zod enum and type per list of section 5 (`storyKind`/`StoryKind`, `bookState`, `pictureState`, `visibility`, `ageBand`, `pictureStyle`, `translation`, `language`, `titlePosition`, `capability`, `jobKind`, `jobState`, `stageKind`, `stageStatus`, `providerCallStatus`, `creditKind`, `ledgerKind`, `priceKind`, `orderStatus`, `consentDocument`), `PAGE_COUNTS = [6, 10, 14]`, `pageCount`/`PageCount`, `PICTURE_STYLES: { id, name }[]`.
- Produces `Db` from `@swistory/shared/db`: any Drizzle Postgres database or transaction over this schema.
- Produces from `@swistory/shared/db/testing`: `createTestDb(): Promise<{ db: Db; client: PGlite; close(): Promise<void> }>`, `addAuthUser(client, id?): Promise<string>`.
- Produces `accountSettingsSchema`, `AccountSettings`: `voiceId` "sample", `translation` "web", `jesusDepiction` null, `movement` true, `tapSounds` true, `autoPageTurn` false.

- [x] **Step 1: Failing tests.** `values`: the ids and order of every list equal section 5's. `schema`, on the test database: (a) `public` holds exactly the fourteen tables of section 7; (b) every table exported from the index has `getTableConfig(t).enableRLS` true, and `pg_class.relrowsecurity` true with no row in `pg_policies`; (c) for each fixed-value column, the quoted values in its check's `pg_get_constraintdef` equal the enum's options; (d) refusals: a Bible book with a value, a file key with no type, a ready picture with no file, a spot half set, credits below 0, a debit with a positive delta, a second debit for a job, a second purchase for an order; (e) deleting the auth row removes the account, consent, books, pages, narrations, jobs, stages, and links and leaves `ledger_entries`, `orders`, and `provider_calls` with `account_id` null; (f) no column of any table is named for a child, a birthday, or an age other than `age_band`.
- [x] **Step 2:** `npx vitest run packages/shared/lib/db` fails: the modules do not exist.
- [x] **Step 3: Implement**, then `npm run db:generate -- --name book_contract`. The foreign key to `auth.users` uses `authUsers` from `drizzle-orm/supabase`, never exported from our index, so no `create table` is written for it.
- [x] **Step 4:** the tests pass; `npm run db:check` is fine; a second `db:generate` says there is nothing to do.
- [x] **Step 5: Commit** `feat(book-contract): the tables for Release 1 and the test database`.

### Task 2: The price codes and the seed

**Files:** Create `packages/shared/lib/db/prices.ts`, `seed-prices.ts`; modify root `package.json` (`db:seed`). Test: `prices.test.ts`.

**Interfaces:** Produces from `@swistory/shared/db/prices`: `PRICE_CODES` (the twelve codes of section 7), `PriceCode`, `seedPlaceholderPrices(db: Db): Promise<void>`.

- [x] **Step 1: Failing tests:** the seed writes one row per code with the kinds and credit kinds of section 7's table; `credits` is 1 on every row but the cap, `amount_centavos` is 1 on packs and the cap and null elsewhere; a row changed to 25 credits keeps 25 after a second seed.
- [x] **Step 2:** fails. **Step 3:** implement with `onConflictDoNothing` on `code`. **Step 4:** passes. **Step 5: Commit.**

### Task 3: Env values and the file store

**Files:** Modify `packages/shared/lib/env/{schema,index}.ts`, `env.test.ts`, `.env.example`, `lib/storage/r2.ts`, `tests/env-access.test.ts` (the R2 exception goes), `packages/shared/package.json`. Create `lib/storage/{index,file-store,memory}.ts`, `storage.test.ts`.

**Interfaces:**
- `storageEnv(): { R2_ACCOUNT_ID; R2_ACCESS_KEY_ID; R2_SECRET_ACCESS_KEY; R2_BUCKET_NAME } | null`: null when none is set, an error naming what is missing when some are. `providerEnv(): ProviderEnv`, the eight optional values.
- From `@swistory/shared/storage`: `interface FileStore { put(key, bytes: Uint8Array, mimeType): Promise<void>; get(key): Promise<StoredFile | null>; remove(key): Promise<void>; urlFor(key, { expiresInSeconds }): Promise<string> }`, `StoredFile = { bytes: Uint8Array; mimeType: string }`, `createMemoryStore()`, `getFileStore()`.

- [x] **Step 1: Failing tests:** both env readers as above; memory put, get, remove, missing is null, and a later change to the caller's bytes does not change the stored ones; the R2 store over a stand-in request handler round-trips bytes, answers null on a 404, throws on a 500, and signs an address for the asked number of seconds; `getFileStore` picks by env.
- [x] **Steps 2 to 5:** fail, implement, pass, commit.

### Task 4: The contract

**Files:** Create `packages/story-engine/contract/{index,limits,words,age-bands,file,book,view,draft,capabilities}.ts`; modify `src/index.ts` (re-exports the contract). Test: `contract/{book,draft,capabilities}.test.ts`, using a `contract/test-book.ts` builder.

**Interfaces:**
- `AGE_BANDS[band] = { maxWordsPerPage, targetWords: { min, max }, suggestedPageCount, description }`, `countWords(text)`.
- `fileRefSchema`, `pageSchema` (and `pageSchemaFor(band)`), `coverSchema`, `characterSchema`, `narrationSchema`, `tapTargetSchema`, `bookSchema`, `approvedBook`, `bookViewSchema`, each with its type; `toBookView(book, urlFor: (key) => string | Promise<string>): Promise<BookView>`.
- `bookChoicesSchema`/`BookChoices` (what `createBook` takes); `storyDraftSchema`/`StoryDraft`; `storyDraftSchemaFor({ kind, ageBand, pageCount })`.
- `CAPABILITY_METHODS[capability][method] = { input, output }`, covering section 8's adapter table; types `MethodName<C>`, `MethodInput<C, M>`, `MethodOutput<C, M>`; `madeFileSchema`, `inputFileSchema`, `storyPlanResultSchema` (discriminated on `outcome`).

- [x] **Step 1: Failing tests:** for each guarantee in section 6, one book that parses and one refused: Bible with a value, Bible with no reference, character with a reference, written character story with no closing verse, a draft character book with none (accepted), 26 words at `3-5`, 25 words accepted, `in_review` with no title / five characters / five pages, pages out of order, approved with one unapproved page, approved page with a `making` picture, approved cover with no art, faithfulness on a character story; a five word label; a spot at 1.2; a FileRef whose key is an address; `toBookView` puts an address on every file and adds nothing else. Draft: wrong page count, wrong kind, over the band's words. Capabilities: every capability has the methods of section 8; the three plan outcomes parse, a 59 word plan is refused.
- [x] **Steps 2 to 5:** fail, implement, pass, commit.

### Task 5: The sample book's data, the provider boundary, and the mocks

**Files:** Create `sample/book/{index,shepherd,honesty,longest-page,narration.json}`, `sample/files/*` (nine PNG, six MP3), `sample/{sample-files,with-sample-files}.ts`; `providers/{index,adapter,errors,settings,registry,build-adapter,made-file,recorded-call,redact}.ts`, `providers/mock/index.ts`. Tests beside each.

**Interfaces:**
- `sampleDraft`, `sampleBook`, `honestyDraft`, `longestPage`; `readSampleFile(key): Promise<StoredFile>`; `withSampleFiles(store, { urlForSample })`; `getBookFiles({ urlForSample })`.
- `Adapter<C> = { capability: C; provider: string; model: string } & methods`; `CallContext = { signal?: AbortSignal; timeoutMs?: number }`; `CallResult<T> = { output: T; costUsd: number; providerRequestId: string | null }`; `adapterMethod(capability, method, run)` parses the input and the output around `run`.
- `ProviderError(code, message, { cause })` with `retryable`; `asProviderError(error)`.
- `resolveProvider<C>(capability: C, env): Adapter<C>`; `buildAdapter` in its own file is the one place items 10 to 12 add lines.
- `readMadeFile(file, { signal? }): Promise<Uint8Array>`.
- `recordedCall(db, { adapter, method, input, context?, estimateUsd?, accountId?, jobId?, stageId?, bookId? }): Promise<CallResult<...>>`.

- [x] **Step 1: Failing tests** for section 12's sample, registry, mocks, and recorded call lines, and Review Focus 3 and 4. For the sample: both drafts fit every band at six pages; every narration's words equal its page's words, in order and inside the length; every key in `sampleBook` reads, and each picture's own width and height match its FileRef; the PNGs are 4 by 3 and under 60 KB; `longestPage` has 90 words; a `sample/` key cannot be written or removed; `sample/../` is refused.
- [x] **Step 2:** fail. **Step 3:** draw the pictures and make the silence with throwaway scripts outside the repo, then implement. **Step 4:** pass, and look at each picture. **Step 5: Commit** (sample data and the boundary as two commits).

### Task 6: The book store and the round trip

**Files:** Create `store/{index,errors,keys,hash,rows,write,accounts,read,create,pages,cover,characters,book-fields,approval,narration,delete}.ts` (files may be merged where small), `sample/{index,make-sample-book}.ts`. Test: `store/store.test.ts`, `sample/make-sample-book.test.ts`.

**Interfaces:** every function of section 9's table with the signatures there, plus calls 6 to 9; `BookStoreError` with `code`: `not_found`, `not_ready`, `not_allowed`; `bookFileKey(bookId, name, mimeType)` gives `books/<bookId>/<name>-<random>.<ext>`; `makeSampleBook(db, files, ownerId): Promise<Book>`.

- [x] **Step 1: Failing tests:** the round trip as section 12 words it, for both stories and for 10 pages; the state rules of section 9, one test per rule; each write unapproves what the table says and nothing else; another owner's book is null; stale narration, including Review Focus 1; Review Focus 2 and 5; `approveAll` changes nothing when one picture is not ready; `deleteBook` removes the rows and every file and touches no other book's.
- [x] **Steps 2 to 5:** fail, implement, pass, commit.

### Task 7: The context files, the handoff, and the checks

- [x] Update `packages/story-engine/AGENTS.md`, `packages/shared/AGENTS.md`, the root `AGENTS.md` lines that say "empty until item 2", `CHANGELOG.md` (one line), and item 2's row and section in the roadmap.
- [x] Prove a Next.js build can import `contract`, `sample/book`, `sample`, and `store` with a throwaway route, then remove it.
- [x] Run `npm run lint`, `typecheck`, `test`, `db:check`, `build` from a clean `npm ci`.
- [x] A fresh reviewer reads the whole branch; fix what matters, test first.
- [x] Write `docs/superpowers/plans/2026-12-24-book-contract-handoff.md`, run the checks again, push `feat/book-contract`, and stop.
