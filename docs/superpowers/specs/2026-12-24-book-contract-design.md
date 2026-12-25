# The book contract, the schema, and the sample book

Roadmap item 2. Written 2026-12-24 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent. Everything else was decided by the engineer in the brainstorm of 2026-12-24, or comes from the direction design (`2026-12-24-new-direction-design.md`) and the roadmap.

## 1. Why

Wave 2 of the roadmap is five items built side by side by sessions that never talk to each other, and wave 3 is five more. That only works if all of them build against the same fixed shapes. This item fixes those shapes:

- what a book is, as the code sees it;
- the tables for all of Release 1, in one migration, so later items rarely need one;
- one interface per provider capability, with a mock for each, so every item runs with no keys;
- one sample book in the repo, so every screen has something real to show.

After this item merges, "the contract is fixed" (roadmap, rule 6). A change to it is its own small PR.

## 2. Goals, non-goals, anti-goals

**Goals**

- A test makes the sample book through the mock adapters, saves it, and reads it back in the book's shape.
- The migration applies cleanly to an empty database, proved in a test with no outside database.
- Items 3 to 14 can each be built from this file, the direction design, and the roadmap, without asking what a book, a page, or a provider call looks like.
- Lint, typecheck, test, build, and `db:check` still need no environment value.

**Non-goals**

- Any screen. This item has no pages and no components.
- Any real provider. The adapters for words, pictures, and voice are items 10, 11, and 12.
- The orchestrator and the stages (item 6), the Bible lookup (item 5), the downloads (item 7), the ledger's rules and payments (item 13). This item gives them their tables and types only.
- Tables for video, the public library, membership, and creator earnings. Those come with items 16 to 19, each with its own migration.

**Anti-goals** (a failure even if it works)

- A table or a type that stores anything about a child.
- A Bible verse's words stored on a book. A book stores references; the words come from the lookup.
- A shape that lets a child see a page, picture, or cover that no adult approved.
- A price, pack size, credit cost, or free allowance written in code.
- A later item having to join tables by itself to get a book.

## 3. Approaches

How the book's shape and the tables relate. The engineer picked the first.

1. **Two hand-written layers with a book store between them (picked).** The book's shape is Zod schemas in `packages/story-engine`. The tables are Drizzle files in `packages/shared/lib/db/schema`. A book store is the only code that turns rows into a book and back. The shape can stay fixed while a table changes, and pages are separate rows, so the job and the adult can write different pages at the same time. The cost is two layers to keep in step; the round trip test in section 12 catches drift.
2. **Derive the shape from the tables** with a tool. One source and less code, but every item would receive flat rows and join them, and a table change would silently change the contract.
3. **The whole book as one stored document** in a JSON column. Simplest to read and write, but the making job writes pages one at a time from stages that run side by side while the adult approves others, and those writes would overwrite each other.

## 4. Where things live

| Folder | Holds |
|---|---|
| `packages/shared/lib/db/values.ts` | Every list of fixed values, once (section 5). Shared cannot import story-engine, because story-engine depends on shared, so the lists live here and the contract imports them. |
| `packages/shared/lib/db/schema/` | The tables (section 7). The seven old files are rewritten in place or emptied; nothing under `lib/db/` is deleted. |
| `packages/shared/lib/db/migrations/` | The one migration, written by `drizzle-kit generate`. |
| `packages/shared/lib/storage/` | The file store interface, a memory store for tests, and the R2 store (section 9). The wrapper that serves the sample book's files is in story-engine, because shared cannot read story-engine's files. |
| `packages/shared/lib/env/` | The new env values (section 11). |
| `packages/story-engine/contract/` | The book's shape and the rules per age band (section 6). |
| `packages/story-engine/providers/` | The capability interfaces, the registry, the recorded call, and `mock/` (section 8). |
| `packages/story-engine/sample/` | The sample book and its files (section 10). |
| `packages/story-engine/store/` | The book store (section 9). |

Folder names inside a package and the files inside each folder are the builder's, as long as each is reachable as `@swistory/story-engine/<folder>` or a `@swistory/shared/<subpath>` export.

**What the item owns, widened (my call).** The roadmap gives item 2 `packages/shared/lib/db/` and `packages/story-engine/`. The work also needs `packages/shared/lib/storage/`, `packages/shared/lib/env/`, `.env.example`, the `exports` in `packages/shared/package.json`, and one line in `tests/env-access.test.ts` (the R2 exception goes away). A new dev dependency goes in the package that uses it, and the price seed may add one script line to the root `package.json`; `package-lock.json` changes with them. Item 2 runs alone, so no other open item owns these. Items 6, 7, and 9 all store files; if the file store were left to "the first item that stores a file", three sessions would each invent one.

## 5. The fixed values

Each is a Zod enum in `values.ts` with its TypeScript type. Tables hold them as text with a check constraint, as SwiVerse does, not as Postgres enum types **(my call)**: adding a value is then a small migration with no type to alter.

| List | Values | Notes |
|---|---|---|
| Story kind | `bible`, `character` | |
| Book state | `draft`, `making`, `failed`, `in_review`, `approved` | |
| Picture state | `waiting`, `making`, `ready`, `failed`, `blocked` | Used by a page's picture, the cover's art, and a character's reference. `blocked` means the picture safety check refused it; the adult never sees a blocked picture **(my call)**. |
| Who can see it | `only_me`, `private_link`, `public` | `public` exists so the shape does not change later; nothing sets it before item 18. |
| Age band | `3-5`, `6-8`, `9-12` | Approved by the engineer for version 1; to be improved after release. |
| Length | 6, 10, 14 | The number of story pages. Stored as a number with a check; the allowed list is one constant. |
| Picture style | `soft-watercolor`, `classic-storybook`, `bright-cartoon`, `paper-cutout`, `crayon-drawing`, `clay-3d`, `flat-pastel`, `pencil-sketch` | Ids and display names here. The prompt text of each style is item 11's. |
| Bible translation | `web`, `kjv` | |
| Language | `en` | Stored per book, so Tagalog and Cebuano can be added. |
| Title position | `top`, `bottom` | |
| Capability | `story_plan`, `story`, `rewrite`, `faithfulness`, `picture`, `picture_check`, `voice`, `screen` | |
| Job kind | `book`, `page_picture`, `page_words`, `characters`, `cover`, `narration` | What a job makes **(my call)**. `book` is the full run; the others are the single actions on the review, cover, and character screens. |
| Job state | `queued`, `running`, `done`, `failed`, `cancelled` | |
| Stage kind | `story`, `characters`, `pictures`, `cover`, `voice` | The roadmap's five steps. |
| Stage status | `pending`, `running`, `done`, `failed`, `skipped` | |
| Provider call status | `running`, `done`, `failed` | |
| Credit kind | `picture`, `video` | Never converted into each other. |
| Ledger kind | `purchase`, `debit`, `refund`, `free`, `adjustment` | `free` is the free first book's grant. |
| Price kind | `pack`, `cost`, `allowance`, `cap` | Section 7, prices. |
| Order status | `pending`, `paid`, `failed`, `expired`, `refunded` | |
| Consent document | `terms`, `privacy` | |

A voice is not a fixed list. A narration stores a voice id as text, so item 12 names the three voices with no contract change **(my call)**. The sample book's voice id is `sample`.

## 6. The book's shape

Zod schemas in `packages/story-engine/contract`, each exported with its inferred type. Field names below are the contract; the builder may add helper types but not rename or drop these.

### Book

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `ownerId` | uuid | The grown-up's account. |
| `kind` | story kind | |
| `title` | text | Empty until the story is written. |
| `scriptureRef` | text or null | Required when `kind` is `bible`, null otherwise. A reference such as "Luke 15:3-7", never the words. |
| `value` | text or null | Required when `kind` is `character`, such as "honesty"; null otherwise. |
| `closingVerseRef` | text or null | Required when `kind` is `character`; optional on a Bible story. A reference only. |
| `translation` | Bible translation | Fixed when the book is created, so a book's verses do not change when the account's setting does **(my call)**. |
| `questions` | list of text | The Talk about it questions. Both kinds have them; one to five. |
| `ageBand` | age band | Who the book is for. It is a fact about the book, never about a child. |
| `pageCount` | 6, 10, or 14 | Story pages only. The cover and the end page are extra and always there. |
| `styleId` | picture style | |
| `idea` | text | What the grown-up typed. |
| `storyPlan` | text | The plan the story was written from, as the grown-up left it. |
| `language` | language | |
| `visibility` | who can see it | |
| `state` | book state | |
| `faithfulness` | list of `{ pageNumber, note }`, or null | What the faithfulness check found added to the passage. Null until the check has run; an empty list means nothing was added. Always null on a character-building story. |
| `cover` | Cover | |
| `characters` | list of Character | One to four once the story is written; empty before. |
| `pages` | list of Page | In order, numbered 1 to `pageCount`. Empty before the story is written. |
| `createdAt`, `updatedAt` | time | |

The end page is not stored. Read mode and the downloads build it from `closingVerseRef`, `scriptureRef`, `translation`, and `questions`, with the verse's words from the lookup.

### Page

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `pageNumber` | whole number, from 1 | |
| `text` | text | The words. At most the age band's maximum (below). |
| `illustrationPrompt` | text | The scene, with no art style in it. |
| `picture` | FileRef or null | |
| `pictureState` | picture state | |
| `tapTarget` | TapTarget | |
| `approved` | yes or no | |
| `narrations` | list of Narration | One per voice that has been made for this page. |

### TapTarget

| Field | Type | Notes |
|---|---|---|
| `label` | text | What the child is shown, such as "the lost sheep". At most four words. |
| `object` | text | What it is in the picture, for a later step that finds it. |
| `spot` | `{ x, y, radius }` or null | Each a fraction of the picture from 0 to 1, with x and y the centre. |

The engineer's pick: a label always, a spot optional. With no spot the whole picture is tappable. With a spot, only the spot reacts. Release 1 never fills the spot for a made book; no provider finds it and no screen edits it. A new picture clears the spot.

### Cover

Kept apart from the pages, not as "page 0" as the source documents had it **(my call)**: a cover has no words to read aloud and has settings a page does not.

| Field | Type | Notes |
|---|---|---|
| `illustrationPrompt` | text | Empty until the story is written. |
| `art` | FileRef or null | The picture with no title on it. |
| `artState` | picture state | |
| `titled` | FileRef or null | The art with the title drawn on by the app. Made by item 9; null until then. |
| `titlePosition` | title position | |
| `showReference` | yes or no | Whether the Bible reference is drawn under the title. |
| `approved` | yes or no | |

### Character

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `position` | whole number, from 1 | The order they are shown in. |
| `name` | text | |
| `description` | text | The fixed look, used in every picture. |
| `reference` | FileRef or null | The picture every page is drawn from. |
| `referenceState` | picture state | |

### Narration

| Field | Type | Notes |
|---|---|---|
| `voiceId` | text | |
| `audio` | FileRef | |
| `durationMs` | whole number | |
| `words` | list of `{ text, startMs, endMs }` | One per spoken word, in order. |
| `stale` | yes or no | True when the page's words have changed since this was made. Worked out by the store from a hash of the words kept with the narration; never set by hand. |

Read mode never plays a stale narration.

### FileRef

`{ key, mimeType, width, height }`, with `width` and `height` null for audio. The key is the file's place in the file store (section 9). A FileRef never holds an address.

### BookView

The same shape as Book with every FileRef also carrying `url`. It is what Read mode (item 4) and the reader app (item 14) receive. `toBookView(book, urlFor)` makes it, where `urlFor` turns a key into an address and is given by the caller. A screen never builds an address from a key itself.

### Rules per age band

One constant, `AGE_BANDS`, keyed by band:

| Band | `maxWordsPerPage` | `targetWords` | `suggestedPageCount` | What it means |
|---|---|---|---|---|
| `3-5` | 25 | 10 to 20 | 6 | A sentence or two per page, read aloud to them. |
| `6-8` | 50 | 20 to 40 | 10 | Short paragraphs, starting to read alone. |
| `9-12` | 90 | 40 to 70 | 14 | Fuller pages, reads alone. |

- `maxWordsPerPage` is a hard limit: the page schema refuses more, the screens and the PDF are laid out against it, and item 10's prompts aim at `targetWords` below it. The maximums are **(my call)**; the targets are the source documents'.
- The band also sets how gently a hard passage is told. That is prompt work for item 10; the contract only says so.
- A word is counted by splitting on white space. One function, `countWords`, used everywhere.

For the items that build the Create screen (item 8), from the brainstorm with the engineer: ask "Who is it for?", not "Child's age"; show each band with its line from the last column; show length as Short, Medium, and Long with the page count, a rough reading time, and the cost; mark the band's suggested length with the same "Suggested" badge the styles use; all three lengths stay selectable; say on the long choice that there is more to check.

### What the shape guarantees

Checked by the schemas, so no item has to check again:

- A Bible story has a `scriptureRef` and no `value`; a character-building story has a `value` and a `closingVerseRef` and no `scriptureRef`.
- A page's words fit its book's age band.
- A book in `in_review` or `approved` has a title, one to four characters, and exactly `pageCount` pages.
- An approved book has exactly `pageCount` pages, every one approved with a ready picture, and an approved cover with ready art. `approvedBook` is its own schema, and it is the only shape the reader app accepts.
- A page or a cover whose picture is not `ready` cannot be approved.

## 7. The tables

One migration, made with `npm run db:generate`. Every table has `id` (uuid, random), `created_at`, and `updated_at` unless it says otherwise, and every time is stored with its zone. Column lists name what matters; indexes, lengths, and the exact checks are the builder's.

**Row level security (my call).** Every table has row level security on and no policy. The apps never query through the Supabase client; Drizzle connects as the owner, which passes it by. So a leaked publishable key reads nothing. A test walks the schema and fails if a table has it off. `drizzle-kit generate` writes the statement when a table is declared with it on, so no migration is edited by hand.

**Check constraints and the rule against raw SQL.** The rule is about queries: every read and write goes through Drizzle's query builder. A check constraint is written in a schema file with Drizzle's `sql` fragment, as SwiVerse does, and the stand-in `auth.users` table in the test helper (section 12) is test setup. Neither is a query the app runs.

**When an account goes (my call).** Deleting the Supabase Auth user removes the account row, and with it everything that is the person's: consent events, books with their pages, characters, and narrations, jobs with their stages, device links, and private links. The money history stays with no name on it: `ledger_entries`, `orders`, and `provider_calls` keep their rows with `account_id` set to null. "Never changed" on a table means the app never updates or deletes a row; these database actions are the one exception. Removing the person's files from the file store is the work of the code that deletes an account (item 3), using `deleteBook` (section 9).

**No triggers and no SQL functions (my call).** SwiVerse keeps its accounts in step with a trigger and writes its ledger through SQL functions, both in hand-written migrations. This repo allows neither. An account row is made by `ensureAccount` in the book store, which item 3 calls at sign in. The ledger is written by Drizzle inside one transaction (item 13).

| Table | One row is | Columns that matter |
|---|---|---|
| `accounts` | A grown-up who signed in | `id` is the Supabase Auth user's id, with a foreign key to `auth.users` that removes the row when the user goes. `email`, `display_name`, `picture_credits` and `video_credits` (whole numbers, never below 0, written only with a ledger row), `settings` (JSON, below), the accepted terms and privacy versions with their times. |
| `consent_events` | One acceptance of the terms or the privacy notice | `account_id`, `document`, `version`, `accepted_at`, `user_agent`. One per account, document, and version. Never changed. |
| `books` | A book | Every scalar field of Book, the cover's fields as `cover_*` columns (a book has exactly one cover), `faithfulness` as JSON, `approved_at`. |
| `characters` | A character in a book | `book_id`, `position`, `name`, `description`, the reference as a file (below), `reference_state`. |
| `pages` | A story page | `book_id`, `page_number` (one per book and number), `text`, `illustration_prompt`, the picture as a file, `picture_state`, `tap_label`, `tap_object`, `tap_x`, `tap_y`, `tap_radius`, `approved_at`. |
| `narrations` | One page read in one voice | `page_id`, `voice_id` (one per page and voice), the audio as a file, `duration_ms`, `words` as JSON, `text_hash`. |
| `jobs` | One run that makes something | `account_id`, `book_id` (always set: the book row exists before its job), `page_id` (for a single page action), `kind`, `state`, `run_id` (the background run's id), `progress` as JSON, `failure_code`, `failure_message`, `started_at`, `finished_at`. |
| `job_stages` | One step of a job; a retry is a new row | `job_id`, `kind`, `attempt` (one per job, kind, and attempt), `status`, `input` and `output` as JSON, `input_hash`, `failure_code`, `failure_message`, `started_at`, `finished_at`. |
| `provider_calls` | One call to a provider, real or mock | `account_id`, `job_id`, `stage_id`, `book_id` (each set to null if its row goes, so cost history stays), `capability`, `provider`, `model`, `provider_request_id`, `input_hash`, `status`, `estimate_usd`, `cost_usd`, `request` and `response` as JSON with no file bytes and no addresses, `error_code`, `error_message`, `started_at`, `finished_at`. |
| `ledger_entries` | One movement of credits. Never changed. | `account_id`, `credit_kind`, `kind`, `delta` (not 0; the sign fits the kind), `balance_after`, `job_id`, `order_id`, `book_id`, `note`. At most one debit and one refund per job. At most one `purchase` per order. |
| `prices` | One number the business sets | `code` (the key, such as `cost:book:10`), `kind`, `credit_kind`, `credits`, `amount_centavos`, `name`, `sort_order`, `is_active`. |
| `orders` | One checkout | `account_id`, `price_code`, `status`, `credit_kind`, `credits`, `amount_centavos`, `currency`, `provider`, `provider_checkout_id` (unique), `provider_payment_id`, `paid_at`. One table for credits now and the membership later. |
| `device_links` | A device a grown-up linked to read Our books | `account_id`, `code_hash` and `code_expires_at` (the short code shown on the creator, kept only as a hash), `token_hash` (what the linked device holds, unique), `label` (a name the grown-up gives the device), `linked_at`, `last_seen_at`, `revoked_at`. Nothing about who uses the device. |
| `private_links` | A book's private link | `book_id` (one per book), `token_hash` (unique), `enabled`, `switched_off_at`. |

**A file in a table** is four columns with a shared prefix: `<name>_key`, `<name>_mime_type`, `<name>_width`, `<name>_height`, all null together when there is no file.

**Approval in a table** is `approved_at`: null means not approved. The shape's `approved` is true when it is set. Changing a page's words or picture sets it back to null; the store does this, not the caller.

**Account settings** are one JSON column read through a Zod schema with a default for every field, so a new setting needs no migration **(my call)**: the read-aloud voice id, the Bible translation, how Jesus is pictured, and Read mode's movement, tap sounds, and auto page turn. Item 3 owns the Settings screen and may add fields to the schema; the choices for how Jesus is pictured are item 11's.

**Prices.** Every price, pack size, credit cost, free allowance, and cap is a row. `credits` holds a number of credits and may be 0 (an action that is free); `amount_centavos` holds money and is null on a row that has none. The codes are part of the contract, exported as constants **(my call)**:

| Code | Kind | Credit kind | What the number is |
|---|---|---|---|
| `cost:book:6`, `cost:book:10`, `cost:book:14` | `cost` | `picture` | `credits` to make a book of that length |
| `cost:new_picture` | `cost` | `picture` | `credits` for a new picture on one page |
| `cost:new_cover` | `cost` | `picture` | `credits` for a new cover picture |
| `cost:rewrite` | `cost` | `picture` | `credits` to rewrite one page's words |
| `cost:characters` | `cost` | `picture` | `credits` to change a character's look and draw the book again |
| `pack:picture:small`, `pack:picture:medium`, `pack:picture:large` | `pack` | `picture` | `credits` in the pack and its price in `amount_centavos` |
| `allowance:free_book` | `allowance` | `picture` | `credits` granted once for the free first book |
| `cap:free_monthly` | `cap` | none | `amount_centavos`: the most the free books may cost swiStories in a month |

`seedPlaceholderPrices` writes one row per code with 1 in each number that row uses, and leaves a row that already exists alone. A later item that needs another code adds it to the constants and the seed; a new row is not a migration. The real numbers are set in the database by the engineer and never enter this repo. How the seed is run as one command is the builder's.

**The old schema files.** `stories.ts`, `story-pages.ts`, `story-characters.ts`, `users.ts`, `subscriptions.ts`, `usage.ts`, and `api-costs.ts` cannot be deleted. Each is either rewritten as one of the new tables or left as a file with a comment and no table, and `schema/index.ts` lists only the new tables. No migration was ever made from them, so there is nothing to drop.

## 8. The provider boundary

Copied in pattern from SwiVerse (`src/pipeline/providers/` there), cut down to what a book needs. A cloud session cannot see SwiVerse, so what matters is written here.

### The registry

- `PROVIDER_<CAPABILITY>=<provider>:<model>`, one variable per capability: `PROVIDER_STORY_PLAN`, `PROVIDER_STORY`, `PROVIDER_REWRITE`, `PROVIDER_FAITHFULNESS`, `PROVIDER_PICTURE`, `PROVIDER_PICTURE_CHECK`, `PROVIDER_VOICE`, `PROVIDER_SCREEN`.
- Unset, empty, or `mock` means the mock adapter. A value with no colon, or with nothing on one side of it, is an error that names the variable. An unknown provider is an error, never a quiet fall back to the mock.
- `resolveProvider(capability, env)` returns the adapter. The registry takes the env record as an argument and reads nothing itself, so the app and the worker can each pass their own.
- **It fails closed.** The mock `screen` and the mock `picture_check` pass everything. Once any of story plan, story, rewrite, picture, or voice names a real provider, resolving a mock `screen` or a mock `picture_check` is an error.
- Items 10, 11, and 12 each add their adapters to the registry's one build function. That file is the one place those three items all touch; each adds its own lines only.

### The adapters

One interface per capability. Each adapter has `provider`, `model`, and its methods. Every method takes its input and a context (`{ signal, timeoutMs }`) and returns `{ output, costUsd, providerRequestId }`, with `costUsd` 0 from a mock. Every input and output is a Zod schema in the contract; the adapter parses what the provider returns before it returns it.

| Capability | Method | Input | Output |
|---|---|---|---|
| `story_plan` | `suggestIdeas` | kind, age band | three ideas, each one sentence |
| | `ideaFromChoices` | kind, age band, and any of: value, Bible character, main character, place | one idea |
| | `writePlan` | kind, idea, age band, page count, the style ids | one of three outcomes, below |
| `story` | `writeStory` | kind, plan, age band, page count, and for a Bible story the reference and the passage's words from the lookup | StoryDraft, below |
| `rewrite` | `rewritePage` | the book's kind, age band, every page's words, and the page number | new words for that page |
| `faithfulness` | `check` | the reference, the passage's words, every page's words | a list of `{ pageNumber, note }` |
| `picture` | `characterReference` | the character, the style | a made file |
| | `pagePicture` | the scene, the style, the age band, the characters' reference files | a made file |
| | `coverArt` | the scene, the style, the age band, the reference files, the title position | a made file |
| `picture_check` | `check` | a picture | `{ safe, reasons }` |
| `voice` | `narrate` | the words, the voice id, the language | a made file, `durationMs`, and the word timings |
| `screen` | `check` | text the grown-up typed | `{ allowed, reason }` |

`writePlan` returns one of:

- `ready`: the plan (60 to 110 words), the reference or the value, and two suggested style ids;
- `no_match`: a Bible idea that fits no real passage, with two nearest references to offer;
- `declined`: with a short, kind reason.

The adapter returns references only. Whether a reference is real is checked by the lookup (item 5), by the code that calls the adapter, never by the model.

`StoryDraft` is what a model can know: the title, the kind, the reference or the value, one to four characters (name and description), the cover's scene, the pages (words, scene, tap label and object), the closing verse as a reference, and the questions. It has no ids, no files, no states, and no verse words. `saveStory` in the book store (section 9) writes a draft into its book.

**A made file** is `{ url, mimeType, width, height }`. A real provider gives an address; a mock gives `mock:<sample key>`. `readMadeFile` returns the bytes for either, and the caller puts them in the file store. Bytes and addresses never go into a `provider_calls` row.

### Errors

`ProviderError` has a `code` and `retryable`. The codes: `provider_unavailable` (an outage, the only one worth another try), `provider_refused` (the provider would not make it), `provider_error` (a bad request or a bad setting), `provider_timeout`, `invalid_output` (the answer did not parse), `job_ended` (the job is no longer running, so no call may open on it). `asProviderError` turns anything else thrown into `provider_unavailable`.

### The recorded call

`recordedCall` is the one way an adapter method is run outside a test of the adapter itself. It writes a `provider_calls` row as `running` with an estimate, runs the method, then closes the row with the cost and the status, or with the error's code and message. A mock call is recorded the same way, with a cost of 0. The stages (item 6) and the Create screen's actions (item 8) both use it.

### The mocks

One mock adapter per capability, answering from the sample book with no network and no delay unless asked.

- **Words.** For a Bible story the mock story is the sample book's. For a character-building story it is the test story in section 10. Both are six pages with every page within 25 words, so they fit every age band, and the mock ignores the band. For 10 or 14 pages the mock repeats its six pages and pictures in order to fill the count.
- **The paths a screen must show.** The mock `writePlan` answers `no_match` when the idea contains "dragon" and `declined` when it contains "monster", the two such rows of the source documents' test table. The mock `faithfulness` check returns one note on page 2, so the review screen has a list to show.
- **Failure and delay.** The model part of the setting picks the behaviour: `mock:fail` throws `provider_unavailable` on every call, `mock:refuse` throws `provider_refused`, `mock:slow` waits about two seconds per call. So `PROVIDER_PICTURE=mock:fail` gives item 6 a failed stage and item 9 a failed picture.
- **The picture check** answers safe, and the screen answers allowed, except that the mock screen refuses text containing "monster".

## 9. The file store and the book store

### The file store

In `packages/shared/lib/storage`. One interface: `put(key, bytes, mimeType)`, `get(key)`, `remove(key)`, and `urlFor(key, { expiresInSeconds })`.

- **The memory store** keeps files in a map, for tests.
- **The R2 store** is the one file that imports the S3 package. It rewrites `r2.ts` in place and reads its values through `storageEnv()`, so the R2 exception in `tests/env-access.test.ts` is removed.
- `getFileStore()` returns the R2 store when its values are set and the memory store when they are not.
- **The sample wrapper** is in story-engine: `withSampleFiles(store, { urlForSample })`. A key that starts with `sample/` is read from the sample book's files in the repo; it cannot be written or removed; its address comes from `urlForSample`, which the app gives (items 3 and 14 serve those files with `readSampleFile`). Every other key goes to the wrapped store. `getBookFiles({ urlForSample })` is `getFileStore()` with the wrapper on, and it is what the apps and the stages use.
- Buckets are private. A file reaches a browser only through `urlFor`, which signs a short-lived address.
- **The memory store is for tests (my call).** It lives in one process, so the app cannot see a file the worker made. Running the app and the worker together needs the dev R2 values; with none set, only the sample book's own files can be shown. A cloud session runs neither, so it loses nothing.
- **What a mock makes is stored like anything else.** A mock adapter answers `mock:sample/...`; the caller reads the bytes with `readMadeFile` and puts them under the book's own key. So a made book never holds a `sample/` key, and removing an old file never touches the sample.
- **Keys (my call).** `books/<bookId>/...`, with a random part in every file name, so a new picture is a new key and no cache shows the old one. The old file is removed after the new one is saved.

### The book store

In `packages/story-engine/store`. Every function takes the database as its first argument, so the app passes `getDb()` and a test passes its own. This is the only place rows become a book.

| Function | Does |
|---|---|
| `ensureAccount(db, { id, email })` | Makes the account row if it is missing. |
| `createBook(db, ownerId, choices)` | Saves a book in `draft` from what the grown-up chose: kind, idea, story plan, the reference or the value, age band, page count, style, and translation. It has no title, pages, or characters yet. Item 8 calls it; whether that is when the plan is first written or when "Create my story book" is pressed is item 8's. |
| `saveStory(db, bookId, draft)` | Writes a StoryDraft into the book: title, questions, closing verse, characters, the cover's scene, and the pages, each with its picture `waiting`. The story stage (item 6) calls it. |
| `getBook(db, bookId, { ownerId })` | The whole Book, or null. With an `ownerId` it returns only that owner's book. |
| `listBooks(db, ownerId)` | For My books: each book's id, title, kind, state, cover, and how many pages are approved. |
| `getApprovedBook(db, bookId)` | The `approvedBook` shape, or null if any part is not approved. The only read of a whole book the reader app uses. |
| `listApprovedBooks(db, ownerId)` | For Our books: the same summary as `listBooks`, approved books only. |
| `setPageWords`, `setPagePicture`, `setPictureState` | Each changes one page and unapproves it; `setPageWords` leaves narrations stale. |
| `setCharacterReference`, `setCoverArt`, `setCoverTitle` | The same for a character and the cover. |
| `setCharacter(db, characterId, { name, description })` | Changes a character. It unapproves nothing by itself: the pictures drawn again afterwards do. |
| `setTitle`, `setQuestions`, `setTapTarget` | Each unapproves what it changes: the cover for the title, the page for its tap target; the questions unapprove nothing, since the adult typed them. |
| `setFaithfulness(db, bookId, notes)` | Saves the faithfulness check's list. |
| `setVisibility(db, bookId, visibility)` | |
| `deleteBook(db, files, bookId)` | Removes the book's rows and its files. |
| `saveNarration(db, pageId, narration)` | Adds or replaces the narration for one page and voice, with the hash of the words it was made from. |
| `approvePage`, `approveCover`, `approveAll` | Refuse a part whose picture is not `ready`. |
| `setBookState(db, bookId, state)` | Moves the book between states. |

The store covers books. The other tables (jobs and stages, provider calls, the ledger, orders, prices, device links, private links, consent) are read and written with Drizzle by the item that owns that work, and `recordedCall` and `seedPlaceholderPrices` are this item's part of that. So item 14 finds a book id from a private link's token itself, then calls `getApprovedBook`.

A later item that needs one more read or write of a book adds a function in a new file of its own in `store/`. That is not a contract change as long as no field, table, or existing function changes **(my call)**.

**The state rules, kept by the store:**

- A change to an approved page or cover unapproves that part, and an `approved` book goes back to `in_review`. From that moment `getApprovedBook` returns null, so the book leaves every shelf.
- A book becomes `approved` only when every page and the cover are approved.
- A book is `draft` from `createBook` until its job starts. `draft` to `making` when the job starts; `making` to `in_review` when the job is done; `making` to `failed` when it fails; `failed` to `making` on another try.

## 10. The sample book

In `packages/story-engine/sample`, as files in the repo.

- **The story:** "The Shepherd and the One Lost Sheep", the book in the mock. A Bible story from Luke 15:3-7, for ages 3 to 5, six pages, in the `soft-watercolor` style, in the World English Bible. Two characters: the shepherd and the sheep. Three Talk about it questions. Every page's words within 25.
- **The words** are written by the cloud session as a faithful, gentle retelling of the passage, with nothing added that changes its meaning. The engineer reads them against the passage in the terminal stage.
- **Tap targets:** every page has a label. Two pages also have a spot placed by hand, so Read mode can be tested both ways.
- **Pictures:** a cover, six pages, and two character references, as PNG files in one shape, 4 wide by 3 high **(my call; a first guess, since item 7 settles the print size with the engineer)**. They are simple flat placeholders, small in bytes, with no lettering. Real pictures replace them when item 11 runs for real.
- **Narration:** one audio file per page and a timing for every word, in the voice `sample`. The engineer picked a real voice, made once in the terminal stage (section 13). The cloud session cannot make a voice, so it ships a placeholder: a silent audio file per page of a fitting length, with the words spaced evenly across it. The files are named so that the terminal stage replaces them without touching code.
- **What the folder exports:** `sampleDraft` (the StoryDraft); `sampleBook`, the whole approved Book with fixed ids and `sample/` keys, for a screen or a test that has no database; `readSampleFile(key)`; and `makeSampleBook(db, files, ownerId)`, which runs the story through the mock adapters, the file store, and the book store, and returns the saved book with new ids and its own keys.

**A second story, for tests and the mock.** A character-building story about honesty: a StoryDraft of six pages, each within 25 words, with no pictures and no voice of its own (the mock gives it the sample's). So that kind is tested too.

**The longest page, as its own fixture.** `longestPage` is one page for the `9-12` band at exactly 90 words, apart from both stories, so Read mode and the PDF can be tested at their longest page.

## 11. Env values

Added to `packages/shared/lib/env` and `.env.example`, each read on first use and none needed for lint, typecheck, test, or build:

- the eight `PROVIDER_*` values, all optional;
- the R2 values (account id, access key id, secret access key, bucket), optional as a group: with none set, the memory store runs.

Provider keys (`ANTHROPIC_API_KEY`, `FAL_KEY`) are added by the items that first use them.

## 12. Tests

Built test first. What must be proved:

- **The round trip.** `makeSampleBook` runs the sample story through the mock adapters into a database and a memory file store, and `getBook` returns a Book that parses, holds the draft's words, characters, and tap targets and the chosen kind, band, length, and style, and whose files in the store are byte for byte the sample's. Ids and keys are new, so they are not compared. This is the roadmap's "done when".
- **The migration applies.** The test database is a real Postgres that runs inside the test process, with the generated migration applied to it **(my call)**. The roadmap asked for "a fake database for tests, as SwiVerse has", but SwiVerse's fake only records the SQL it is sent, so a book could not be read back from it. An in-process Postgres gives the round trip and proves the migration on an empty database with no outside service. It needs one dev dependency (PGlite, with Drizzle's driver for it) and a stand-in `auth.users` table made before the migration runs. The builder checks the current docs for both before using them. The same helper is exported for later items' tests.
- **The shape's guarantees** in section 6, each with a case that passes and one that is refused.
- **The state rules** in section 9, including that an edited approved page drops the book out of `getApprovedBook`.
- **The registry:** unset is the mock, a bad value names its variable, an unknown provider is refused, and the two fail-closed cases.
- **The mocks:** each capability answers in its output schema; the `no_match`, `declined`, `fail`, `refuse`, and `slow` behaviours.
- **The recorded call** writes one row and closes it on success and on failure.
- **Row level security** is on for every table in the schema index.
- **No drift:** every value list in `values.ts` matches its check constraint.

`npm run db:check` joins the checks for this item.

## 13. The terminal stage

On top of the steps every item shares, and the roadmap's Terminal list for item 2:

1. Apply the migration to the dev database on the engineer's yes, and read the tables back.
2. Run `seedPlaceholderPrices` and `makeSampleBook` against the dev database.
3. **Make the real narration.** On the engineer's yes and under a small limit: check fal's model page for a voice model that returns word timings (SwiVerse's `fal-voice.ts` on this computer is a working reference), make the six pages with a throwaway script that is not committed, and replace the placeholder audio and timings. Item 12 builds the real adapter; this is a one-time recording.
4. The engineer reads the sample story against Luke 15:3-7, looks at the placeholder pictures, and plays the narration while watching the timings.
5. With the dev R2 values set, put a file and read it back.

## 14. Left to the builder

- The files inside each folder, and the names of helpers not named here.
- Indexes, text length limits, and the exact wording of each check constraint.
- Which old schema file becomes which new table.
- How the price seed is run as one command.
- How the placeholder pictures and the silent audio are made, as long as the files are small and committed.
- The hash used for `text_hash` and `input_hash`.
- The context files: `packages/story-engine/AGENTS.md` and `packages/shared/AGENTS.md` get what this item adds.

## 15. Calls made by the agent

For the engineer to check while reading. Each is marked **(my call)** where it appears.

1. Item 2 also owns the file store, the env module, and `.env.example` (section 4).
2. Fixed values are text with a check, not Postgres enum types (section 5).
3. A fifth picture state, `blocked`, for a picture the safety check refused (section 5).
4. The job kinds (section 5).
5. A voice is a text id, not a fixed list (section 5).
6. A book keeps its own Bible translation (section 6).
7. The cover is its own shape, stored as columns on the book (sections 6 and 7).
8. The maximum words per page: 25, 50, 90 (section 6).
9. Row level security on with no policies; no triggers and no SQL functions (section 7).
10. Account settings are one JSON column (section 7).
11. File keys carry a random part, so a new picture is a new key (section 9).
12. Sample pictures are 4 by 3 (section 10).
13. An in-process Postgres for tests in place of SwiVerse's recording fake (section 12).
14. When an account goes, what is the person's is removed and the money history stays with no name on it (section 7).
15. The price codes (section 7).
16. The memory file store is for tests only, so the app with the worker needs the dev R2 values (section 9).
17. A later item may add a book store function in a file of its own without that being a contract change (section 9).
