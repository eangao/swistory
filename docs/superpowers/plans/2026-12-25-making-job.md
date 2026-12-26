# The Making Job Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A background job makes a story book part by part, saves each part at once, survives a crash, can be cancelled and carried on, and can always say how far it is.

**Architecture:** Everything that decides is plain code in `packages/story-engine/stages/`, given its database, file store, adapters, credits, and background runs as arguments. A job is a list of parts in `jobs.progress`; one runner works through it, and every write is a transaction that first proves the run still owns the job. Three thin Trigger.dev tasks and one server-only file in the creator app plug the real things in.

**Tech Stack:** TypeScript 6 strict, Drizzle on Postgres (PGlite in tests), Zod 4, Trigger.dev SDK 4.7.6, Vitest 4. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-25-making-job-design.md` ("the design"). Where this plan is silent the design decides. The contract is `docs/superpowers/specs/2026-12-24-book-contract-design.md`.

## Global Constraints

- Change only: `packages/story-engine/stages/`, one new file `packages/story-engine/store/making.ts` with its export line in `store/index.ts`, `apps/creator/src/trigger/`, `apps/creator/trigger.config.ts`, `apps/creator/src/server/making.ts` (and its test), one env value in `packages/shared/lib/env/` with its line in `.env.example`, `apps/creator/src/scripts/making.ts` with its line in the root `package.json`, and the item's own lines in the context files. Never the contract, the mocks, the tables, `sample/`, or `packages/story-engine/export/`. No migration, no screen, no route, no server action. If something outside is needed, stop and report it.
- `packages/story-engine/stages/` never imports Trigger.dev and never reads env. `process.env` is read only in `packages/shared/lib/env` and config files.
- Mock providers only. Never call a real provider.
- Lock order is always account, then book, then job. No transaction is open while a provider or the file store works. Inside a transaction use only its `tx`: on the test database using the outer `db` there hangs for ever.
- Every provider call goes through `recordedCall`. Queries only through Drizzle's builder, no raw SQL. Books are written only through the store.
- A picture that did not pass the safety check is never put in the file store. A picture check that fails is a failed picture, never a pass.
- `failure_message`, stage `output`, and logs hold ids, codes, counts, and times only: never a provider's or the database's own message (Drizzle's quotes values), never words of the idea, plan, or story, never an address.
- Failure codes, exactly: `passage_missing`, `provider_down`, `provider_refused`, `provider_problem`, `picture_blocked`, `run_lost`, `run_failed`.
- Refusals, exactly: `not_found`, `busy`, `wrong_state`, `nothing_to_do`, `not_switched_on`, `not_enough_credits`. A refusal is an answer, not a throw.
- Style: double quotes, semicolons, extensionless relative imports, named exports, short comments in plain English that say why. Tests sit next to their source as `*.test.ts`; Vitest globals are on. Build test first. Files stay focused; under about 250 lines each.
- Node: `export PATH=/opt/node24/bin:$PATH`. One file: `npx vitest run <path>`. Run lint, typecheck, and tests side by side in one command, not one after another. Do not run the whole test suite more than once per task.
- Commits: scope `making-job`, author already set in git config, ending with these two lines:
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_013uL6ByoG3mejDxGi3hEX1s`. Never push.

## Review Focus

1. The old run wakes up after the sweeper gave the job to a new one (a retry of a run thought dead): it must not take the job back (Task 2).
2. A provider answers in the right shape but wrong for this book: a page over its band's words, a wrong page count, a note on page 99. It is `provider_problem`, never three crashed runs (Task 4).
3. A cancel lands between the trigger call and the saving of its run id: the run started must still be cancelled (Task 3).
4. A try again that was to write a new story is itself cancelled or fails before the story is saved: the next one still writes a new story and never draws the old one (Task 1).
5. A database error carries story words in its message: nothing of it reaches the rows, the logs, or what the task throws to Trigger.dev (Task 5).

## Calls made by the builder

Where the design left something open. Each is **(my call)**.

1. A part names its page or character by number, not by id. Each failed part keeps its failure code.
2. The read-aloud voice is read from the account's settings when the job starts and kept in `progress`, so one book never mixes two voices.
3. A run is told the job's count of resumes. A run with an old count cannot claim the job.
4. When the sweeper starts a new run, the job goes back to `queued` with no `run_id` until that run claims it.
5. A failed book with nothing left to make is finished inside the start, with no background run.
6. `startBook` after `passage_missing` is refused with `wrong_state`.
7. A missing pictures job fails only when none of its pictures could be made. It can be cancelled, as it is a `book` job.
8. "Left undrawn by the last characters job" means the last one that finished. A cancelled one has its free carry on.
9. When every page fails, the job's code is the first failed page's.
10. An answer that parses but does not fit the book counts as `provider_problem`.
11. A `queued` job that could not be started for 24 hours fails with `run_lost`, so nothing waits forever.
12. A run that finished but left its job open counts as lost.
13. Time limits of a call: story 5 minutes, picture 3, new words, the faithfulness check, and voice 2, picture check 1. Reference addresses last 15 minutes. `make-book` runs 5 at once for up to an hour, `make-part` 4 at once for up to 15 minutes.
14. `getMaking` gives a picture as its key and its address, so a screen that asks every two seconds can keep the first address it got for a key and not load the picture again.
15. `getOpenParts` gives `failure` only for a part with no ready picture, and `lastTryFailed` when a new picture failed but the old one was kept.
16. What a run throws to Trigger.dev is a new error with the first one's class, code, and stack lines, never its message.
17. The script is `apps/creator/src/scripts/making.ts` (under `src`, so typecheck covers it), run with the `react-server` condition so that it can import the same server-only file as the screens.

## File Structure

| File | Holds |
|---|---|
| `stages/failures.ts` | Failure codes, from a `ProviderError` to a code, `codeOf(error)` for logs |
| `stages/progress.ts` | The Zod shape of `jobs.progress`, parsed on every read |
| `stages/parts.ts` | Pure: the parts of each kind, what a job touches, conflicts, what follows a book or a characters job, when a phase's failures fail the job |
| `stages/deps.ts` | `Credits`, `Runs`, `Log`, and the dependency bundles |
| `stages/job.ts` | Job rows: read, lock, claim, the guarded change, stage rows |
| `stages/end.ts` | The one function that ends a job |
| `stages/launch.ts`, `stages/start.ts`, `stages/cancel.ts` | Starting, and cancelling |
| `stages/call.ts`, `stages/make-picture.ts`, `stages/make-part.ts` | A provider call with its tries; a picture with its check; each kind of part |
| `stages/run.ts` | The runner |
| `stages/sweep.ts` | The sweeper |
| `stages/read.ts` | `getMaking`, `getOpenParts` |
| `stages/testing.ts` | Test helpers: a world with a database, an account, fakes |
| `stages/index.ts` | What the app imports as `@swistory/story-engine/stages` |
| `store/making.ts` | `lockBook`, `saveCharacterLook`, `saveRewrite`, `restPictures` |

---

### Task 1: The parts of a job

**Files:**
- Create: `packages/story-engine/stages/failures.ts`, `packages/story-engine/stages/progress.ts`, `packages/story-engine/stages/parts.ts`
- Test: `packages/story-engine/stages/progress.test.ts`, `packages/story-engine/stages/parts.test.ts`

**Interfaces:**
- Consumes: `Book` from `../contract`; `PriceCode` from `@swistory/shared/db/prices`; `JobKind`, `JobState` from `@swistory/shared/db/values`; `ProviderError` from `../providers`.
- Produces:

```ts
// failures.ts
export const failureCode = z.enum([...the seven, in the order above]);
export type FailureCode;
export function failureOf(error: ProviderError): FailureCode; // provider_unavailable→provider_down, provider_refused→provider_refused, all others→provider_problem
export function codeOf(error: unknown): string; // first string `code` on the error or its causes, else its class name, else "unknown". Never a message.

// progress.ts
export const partKind = z.enum(["story", "check", "words", "character", "cover", "page", "voice"]);
export const partState = z.enum(["waiting", "making", "done", "failed", "blocked"]);
export type Part = { kind: PartKind; number: number | null; state: PartState; code: FailureCode | null };
// number: the page or character position; null exactly for story, check, cover. The schema refuses anything else.
export type CharacterChange = { position: number; name: string; description: string };
export type Progress = {
  mode: "whole" | "missing_pictures"; // only a `book` job is ever missing_pictures
  parts: Part[]; voiceId: string; picturesStarted: boolean;
  chargedJobId: string | null; resumes: number; changes: CharacterChange[];
};
export const progressSchema; export const readProgress: (value: unknown) => Progress;
export const newPart: (kind: PartKind, number?: number | null) => Part; // waiting, no code

// parts.ts
export type Phase = "story" | "characters" | "cover" | "pictures" | "voice"; // = StageKind, in this order: PHASES
export const PHASES: readonly Phase[]; export const phaseOf: (part: Part) => Phase; // story, check, words → "story"
export const bookPrice: (pageCount: PageCount) => PriceCode;
export const isMissing: { narration(page: Page, voiceId: string): boolean };
export function partsLeft(book: Book, voiceId: string): Part[]; // story+check, or what is not there
export function partsAfterStory(book: Book, voiceId: string): Part[]; // every character, cover, page, voice that is not there
export function missingPictures(book: Book): Part[]; // cover then pages with state other than ready
export type PastJob = { kind: JobKind; state: JobState; failureCode: string | null; pageId: string | null; id: string; progress: Progress };
export type NextJob = { action: "new" | "carry_on" | "try_again"; parts: Part[]; priceCode: PriceCode | null; chargedJobId: string | null; picturesStarted: boolean; changes: CharacterChange[] };
export function nextBookJob(book: Book, last: PastJob | null, voiceId: string): NextJob | null; // last = the last whole `book` job. null = refused
export function nextCharactersJob(last: PastJob | null): NextJob | null;
export function overlaps(a: Touch, b: Touch): boolean;
export type Touch = "everything" | { cover: boolean; pages: "all" | number[] };
export function touchOf(job: Pick<PastJob, "kind" | "pageId" | "progress">): Touch;
export function isPictureFree(book: Book, target: "cover" | number, jobsNewestFirst: PastJob[]): boolean;
export function judge(phase: Phase, job: { kind: JobKind; progress: Progress }, readyPages: number): FailureCode | null;
```

**Rules that the tests pin** (each is at least one test; use `sampleBook`, spread and changed, as the book, no database):

- `partsLeft` of a draft Bible book is `[story, check]`; of a draft character book `[story]`. With pages and null `faithfulness` on a Bible story: `check` first, then what is missing. Order: characters by position, cover, pages, voices. Missing means state other than `ready`; a voice is missing when no narration in `voiceId`, or a stale one.
- `nextBookJob`: `draft` → `new`, priced `cost:book:<pageCount>`. `failed` with last job cancelled and `picturesStarted` → `carry_on`, price null, `chargedJobId` copied from the last job, `picturesStarted` true. `failed` otherwise → `try_again`, priced, `picturesStarted` false. A `failed` book with an empty list → same action, price null, `chargedJobId` null on a try again. Last job's code `passage_missing` → null. Any other state → null. `chargedJobId` is null when a price is to be charged (the start fills in the new job's id).
- **A new story from the same plan** (parts = story, and check for Bible), on a **try again only** (a carry on keeps the story and is `partsLeft`, since a cancel loses nothing made), when the last job has a `character` part that is `blocked`, or `failed` with `provider_refused`; **or when the last job's `story` part is not `done`** (Review Focus 4: J1's character blocked, J2 cancelled before its story → J3 still writes). An outage on a character (`provider_down`) keeps the story.
- `nextCharactersJob`: last cancelled with `picturesStarted` → `carry_on`: a copy of its list where `done` stays done and everything else is waiting with no code, price null, `chargedJobId` copied, `picturesStarted` true, `changes` copied. Failed, or cancelled before pictures → `try_again`: every part waiting, `cost:characters`, `picturesStarted` false. Done, open, or none → null.
- `touchOf`: whole `book` and `characters` → everything; missing pictures → its list; `page_picture`, `page_words` → their page; `cover` → the cover; `narration` with a `pageId` → its page; without → all pages, not the cover. Page numbers come from the parts.
- `isPictureFree`: true when the target is not `ready`. Else walk the jobs newest first: the first job with a `done` part for the target → false; the first `characters` job in state `done` whose part for the target is `failed` or `blocked` → true; none → false.
- `judge`, after a phase is worked through: `story` phase: any story, check, or words part `failed` → its code. `characters` phase: any character `failed` or `blocked` → its code. `cover` phase: only for kind `cover`. `pictures` phase: whole `book` with `readyPages` 0 → the first failed page's code; `characters` kind with no page part `done` → the same; `page_picture` failed → its code; missing pictures with no part `done` → the first part's code. `voice` phase: only `narration` with no voice part `done`. A `blocked` part's code is `picture_blocked`. Everything else null. An absent code falls back to `run_failed`.

- [ ] **Step 1:** Write `progress.test.ts` (a good progress parses; a page with no number, a cover with one, an unknown state are refused) and `parts.test.ts` with the rules above, plus `failureOf` for every `ProviderErrorCode` and `codeOf` on an error whose `cause` has `code: "23505"` and whose message holds story words (answers `"23505"`).
- [ ] **Step 2:** Run `npx vitest run packages/story-engine/stages`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement the three files.
- [ ] **Step 4:** Run again. Expected: PASS. Then lint and typecheck of the workspace.
- [ ] **Step 5:** Commit `feat(making-job): the parts of a job and what follows it`.

### Task 2: Job rows, the guard, and the one ending

**Files:**
- Create: `packages/story-engine/store/making.ts`, `packages/story-engine/stages/{deps,job,end,testing}.ts`
- Modify: `packages/story-engine/store/index.ts` (one export line)
- Test: `packages/story-engine/store/making.test.ts`, `packages/story-engine/stages/job.test.ts`, `packages/story-engine/stages/end.test.ts`

**Interfaces:**
- Consumes: Task 1; the store's functions, all of which accept a transaction as `db`.
- Produces:

```ts
// store/making.ts. Each takes a Db, which may be a transaction.
export function lockBook(tx: Db, bookId: string, owner?: { ownerId: string }): Promise<Book | null>; // for update, then getBook
export function saveCharacterLook(db: Db, characterId: string, look: { name: string; description: string; reference: FileRef }): Promise<FileRef[]>; // one transaction
export function saveRewrite(db: Db, pageId: string, rewrite: { text: string; notes: FaithfulnessNote[] | null }): Promise<void>;
// notes null: not a Bible story. The notes are for the whole book; only this page's replace the old ones, ordered by page.
// A book whose faithfulness is still null takes them all.
export function restPictures(db: Db, bookId: string, parts: { characters: number[]; cover: boolean; pages: number[] }): Promise<void>;
// of the named parts, those in state `making` go back to `waiting`; no other state changes

// deps.ts
export type Credits = {
  charge(tx: Db, input: { accountId: string; bookId: string; jobId: string; priceCode: PriceCode }): Promise<"ok" | "not_enough_credits">;
  refund(tx: Db, input: { chargedJobId: string }): Promise<void>;
};
export const noCredits: Credits; // until item 13: charge answers ok, refund does nothing. Say so in its comment.
export type TaskName = "make-book" | "make-part";
export type RunLook = { state: "alive" } | { state: "ended"; how: "lost" | "failed"; endedAt: Date | null };
export type Runs = {
  start(input: { task: TaskName; jobId: string; resumes: number }): Promise<string>; // the run's id
  cancel(runId: string): Promise<void>;
  look(runId: string): Promise<RunLook>;
};
export type Log = (event: string, fields: Record<string, string | number | boolean | null>) => void;
export type JobDeps = { db: Db; credits: Credits; log: Log; now: () => Date };
export type StartDeps = JobDeps & { runs: Runs | null }; // null: not switched on

// job.ts
export type JobRow = Omit<typeof jobs.$inferSelect, "progress"> & { progress: Progress };
export type Run = { jobId: string; runId: string; resumes: number };
export class JobEnded extends Error {}
export const isOpen: (state: JobState) => boolean; // queued or running
export const taskOf: (kind: JobKind) => TaskName; // book, characters → make-book
export function readJob(db: Db, jobId: string): Promise<JobRow | null>;
export function bookJobs(db: Db, bookId: string): Promise<JobRow[]>; // newest first
export function changeJob<T>(db: Db, jobId: string, allow: (job: JobRow) => boolean, work: (tx: Db, job: JobRow, book: Book) => Promise<T>): Promise<T>;
// locks the book, then the job; throws JobEnded when either is gone or `allow` says no; after `work`, writes `job.progress`, which `work` may change
export function changeAsRun<T>(db: Db, run: Run, work: ...same): Promise<T>; // allow: state running and run_id is this run's
export function claimJob(deps: JobDeps, run: Run): Promise<JobRow | null>;
export function restJob(tx: Db, job: JobRow, stages: { status: "failed" | "skipped"; code: string }, now: Date): Promise<void>;
export function openStage(db: Db, run: Run, kind: StageKind): Promise<string>; // next attempt, status running, its id
export function closeStage(db: Db, run: Run, stageId: string, result: { status: "done" | "failed"; output: { made: number; failed: number; blocked: number }; code: FailureCode | null }): Promise<void>;

// end.ts
export type Outcome = { state: "done" } | { state: "cancelled" } | { state: "failed"; code: FailureCode; message: string };
export type Ending = { ended: false } | { ended: true; refunded: boolean; runId: string | null };
export function endJob(deps: JobDeps, jobId: string, outcome: Outcome, run?: Run): Promise<Ending>;
export function endJobIn(tx: Db, deps: Pick<JobDeps, "credits" | "now">, job: JobRow, outcome: Outcome): Promise<{ refunded: boolean }>; // the locks already held
export function failRun(deps: JobDeps, run: Run): Promise<void>; // the task's failure hook: endJob with run_failed
```

**Behaviour:**

- `claimJob`: null when the job is gone, not open, or `run.resumes` differs from `progress.resumes`. Otherwise in one transaction: `restJob` (code `run_lost`), state `running`, this `run_id`, `started_at` when null. A second attempt of the same run claims again.
- `restJob`: parts `making` become `waiting` and `restPictures` the same ones; this job's `job_stages` still `pending` or `running` are closed with the given status, code, and time; its `provider_calls` still `running` become `failed` with `error_code` `job_ended`. Nothing else changes.
- `endJob`: reads the job for its account and book; one transaction locks account, book, job. `{ ended: false }` when the job is gone or no longer open, or when `run` is given and is not the job's: `progress.resumes` must match, and `run_id` must be this run's or null. Then `endJobIn`.
- `endJobIn`: `restJob` (cancelled → `skipped`, failed → `failed`, with the code), the job's state, `failure_code`, `failure_message`, `finished_at`. A whole `book` job: done → `in_review`, and then `approved` when every page and the cover are already approved; failed or cancelled → `failed`. No other job changes the book's state. Refund, once, when `chargedJobId` is set and the job failed, or was cancelled with `picturesStarted` false.

**`testing.ts`** (later tasks extend it):

```ts
export type World = { test: TestDb; db: Db; files: FileStore; accountId: string; credits: Credits & { calls: ({ type: "charge"; jobId: string; priceCode: PriceCode } | { type: "refund"; chargedJobId: string })[]; enough: boolean };
  runs: Runs & { started: { task: TaskName; jobId: string; resumes: number }[]; cancelled: string[]; looks: Map<string, RunLook>; down: boolean };
  logs: unknown[]; clock: { now: Date }; deps: StartDeps };
export function openWorld(): World; // registers beforeAll/beforeEach/afterAll: one database per file, a fresh account, files, fakes per test. Getters, so destructure inside tests.
export function draftBook(world: World, choices?: Partial<BookChoices>): Promise<Book>; // sample's Bible choices; honestyChoices exported for the other kind
export function wholeBook(world: World, options?: { state?: "in_review" | "approved"; choices?: Partial<BookChoices> }): Promise<Book>; // story, pictures, notes, and voices written through the store with small fake files that are really put in `files`
export function addJob(world: World, book: Book, job: { kind: JobKind; state?: JobState; progress?: Partial<Progress>; runId?: string | null; pageId?: string | null; failureCode?: string }): Promise<JobRow>;
```

- [ ] **Step 1:** Write the tests. `making.test.ts`: `saveRewrite` keeps the other pages' notes and replaces this page's; two rewrites one after another on two pages keep both; `restPictures` leaves `ready` and `failed` alone; `lockBook` with another owner is null. `job.test.ts`: each claim case; **a run with an old count is refused after a new run took over, and `changeAsRun` by the old run throws `JobEnded`** (Review Focus 1); `changeJob` on a deleted book throws `JobEnded`; the second stage of one kind gets attempt 2. `end.test.ts`: every line of `endJobIn`; only the first of two endings wins and only one refund is recorded; an ending by a run that lost the job changes nothing; all approved while making → `approved`; a failed missing pictures job leaves an `in_review` book alone; a cancelled job's page in `making` is `waiting` again and its open rows closed.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run packages/story-engine/stages packages/story-engine/store`, lint, typecheck. Expected: PASS.
- [ ] **Step 5:** Commit `feat(making-job): job rows, the guard on every write, and the one ending`.

### Task 3: Starting and cancelling

**Files:**
- Create: `packages/story-engine/stages/{launch,start,cancel}.ts`
- Test: `packages/story-engine/stages/start.test.ts`, `packages/story-engine/stages/cancel.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:

```ts
export type Refusal = "not_found" | "busy" | "wrong_state" | "nothing_to_do" | "not_switched_on" | "not_enough_credits";
export type Started = { ok: true; jobId: string } | { ok: false; reason: Refusal };
export type Asked = { accountId: string; bookId: string };
export function startBook(deps: StartDeps, asked: Asked): Promise<Started>;
export function startMissingPictures(deps: StartDeps, asked: Asked): Promise<Started>;
export function startPagePicture(deps: StartDeps, asked: Asked & { pageNumber: number }): Promise<Started>;
export function startCover(deps: StartDeps, asked: Asked): Promise<Started>;
export function startPageWords(deps: StartDeps, asked: Asked & { pageNumber: number }): Promise<Started>;
export function startNarration(deps: StartDeps, asked: Asked & { pageNumber?: number }): Promise<Started>;
export function startCharacters(deps: StartDeps, asked: Asked & { changes: { characterId: string; name: string; description: string }[] }): Promise<Started>;
export function continueCharacters(deps: StartDeps, asked: Asked): Promise<Started>;
export function launchJob(deps: StartDeps, jobId: string): Promise<void>;
export function cancelMaking(deps: StartDeps, asked: Asked): Promise<{ ok: true; creditsBack: boolean } | { ok: false; reason: "not_found" | "nothing_open" }>;
```

**Behaviour:**

- All starts share one `startJob(deps, asked, plan)` where `plan(book, jobs, voiceId)` is pure and answers a refusal or `{ kind, pageId, parts, priceCode, mode, changes, chargedJobId, picturesStarted }`. Order of checks: `runs` null → `not_switched_on`; lock the account (for update; gone → `not_found`), lock the book as its owner (`not_found`; an id that is not a uuid is `not_found` too); any open job of the book that overlaps → `busy`; then the state, then what is left. `not_enough_credits` undoes everything: no job row, the book's state as it was.
- `voiceId` is `accountSettingsSchema.parse(account.settings).voiceId`.
- `created_at` is the later of `deps.now()` and one millisecond after the book's newest job, so "the last job" is never a tie.
- A whole `book` start moves the book to `making`. With an empty list the job is ended as done by `endJobIn` in the same transaction and nothing is launched.
- `charge` is called only with a price code, and then `chargedJobId` is the new job's id.
- `page_picture` is free by `isPictureFree`, else `cost:new_picture`; `cover` the same with `cost:new_cover`; `page_words` is `cost:rewrite` with parts words, voice; `narration` is always free. A page number the book does not have is `not_found`.
- `startMissingPictures` needs `in_review`. `startCharacters` drops a change equal to what the character already is; none left → `nothing_to_do`; an id that is not the book's → `not_found`; names and looks parsed with the contract's `characterName`/`characterDescription` rules (through `characterSchema.shape` if those are not exported from the contract's index). Its parts: each changed character, the cover, every page.
- `launchJob`: starts the run outside any transaction, then saves `run_id` only while the job is open with the same count and no `run_id`. If by then the job has ended, it cancels the run just started (Review Focus 3). A start that throws is logged as `start_failed` with `codeOf`, and the job stays `queued`.
- `cancelMaking`: finds the open whole `book`, missing pictures, or `characters` job; `endJob` first, then `runs.cancel`, whose failure is logged and not thrown. `creditsBack` is the ending's `refunded`.

- [ ] **Step 1:** Write the tests: every refusal for its own reason; **two starts at the same moment** (`Promise.all`) give one `ok` and one `busy`, one job, one charge; pictures for pages 2 and 3 open together, page 2 twice is `busy`, whole narration with page 2's picture open is `busy`, whole narration with the cover open is fine; a draft, a carry on, a try again, a missing pictures start, each with its parts, price, `chargedJobId`, and book state; the empty failed book ends `in_review` with no run and no charge; a free new picture for a page with none and for one the last finished characters job left, and paid again once drawn; `runs.down` leaves the job `queued` with the caller told `ok`; **a cancel during `runs.start`** cancels the run; cancel before and after `picturesStarted`; **the carry on rule:** cancel after the pictures, carry on, cancel at once: no refund, and the next is again a free carry on.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the `stages` folder, lint, typecheck. Expected: PASS.
- [ ] **Step 5:** Commit `feat(making-job): starting a job, carrying on, trying again, and cancelling`.

### Task 4: Making one part

**Files:**
- Create: `packages/story-engine/stages/{call,make-picture,make-part}.ts`
- Modify: `packages/story-engine/stages/deps.ts`, `packages/story-engine/stages/testing.ts`
- Test: `packages/story-engine/stages/make-part.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:

```ts
// deps.ts
export type RunDeps = JobDeps & { files: FileStore; adapter: <C extends Capability>(capability: C) => Adapter<C>; wait: (ms: number, signal?: AbortSignal) => Promise<void> };
// call.ts
export class PartFailed extends Error { constructor(readonly state: "failed" | "blocked", readonly code: FailureCode, readonly what: string) }
export type PartContext = { deps: RunDeps; run: Run; job: JobRow; stageId: string; signal?: AbortSignal };
export function callProvider(ctx, capability, method, input): Promise<MethodOutput>;
export function withTries<T>(ctx: PartContext, what: string, work: () => Promise<T>): Promise<T>;
// make-picture.ts
export function drawPicture(ctx: PartContext, name: string, draw: () => Promise<MadeFile>): Promise<FileRef>; // checked, read, and stored
export function removeFiles(deps: Pick<RunDeps, "files" | "log">, jobId: string, files: FileRef[]): Promise<void>; // never throws
// make-part.ts
export function makePart(ctx: PartContext, part: Part): Promise<"done" | "failed" | "blocked">;
```

**Behaviour:**

- `makePart`: (1) `changeAsRun`: the part becomes `making`; for a character, cover, or page, `picturesStarted` becomes true, and the picture's state in the book becomes `making` only where it is not `ready`. (2) The work, with no transaction open. (3) `changeAsRun`: the store writes and the part `done`, together. (4) Files no longer used are removed after the commit.
- `PartFailed`: in one `changeAsRun` the part takes its state and code, and a picture that is not `ready` takes the same picture state. Answers the state. Logged as `part_failed` with job, part, number, code.
- `JobEnded`, a `ProviderError` with `job_ended`, and any error that is neither `PartFailed` nor a `ProviderError` go through to the caller. Whenever step 3 does not commit, for any reason, the files just stored are removed first.
- `withTries`: only `provider_unavailable` is tried again, three times in all, waiting 2000 then 8000 ms through `deps.wait`. The last failure and every other code become `PartFailed("failed", failureOf(error), what)`, except `job_ended`. `what` is such as `picture.pagePicture`. `readMadeFile` is tried the same way, by itself, without drawing again.
- `callProvider` uses `recordedCall` with the job's account, book, job, and stage, the signal, and the time limits in "Calls made by the builder" 13.
- `drawPicture`: draw, `picture_check.check` on the answer's address, and only when safe read and `put` under `bookFileKey`. Unsafe: draw once more; unsafe again → `PartFailed("blocked", "picture_blocked", ...)`. A check that fails after its tries is a failed picture.
- Each kind, as the design's section 5 "Each part": story (Bible: `lookUpPassage`; not found → `passage_missing`; the draft is checked with `storyDraftSchemaFor(book)` before saving; the save adds `partsAfterStory` of the saved book to the list, in the same transaction), check, words (`pageTextFor(book.ageBand)`; Bible: the check on the book with the new words in place; `saveRewrite`), character (`changes` for its position decide the name and look sent, and `saveCharacterLook` saves them with the picture; without a change `setCharacterReference`), cover, page (every character's reference, signed for 15 minutes right before each draw), voice (`voiceId` of the progress; `saveNarration` with the words that were sent).
- An answer that does not fit this book is `PartFailed("failed", "provider_problem", ...)`: a draft of the wrong length or over the band's words, new words over the band, a note on a page the book does not have (Review Focus 2).

**`testing.ts` gains:** `world.runDeps(overrides?: { adapters?: Partial<{ [C in Capability]: Partial<Adapter<C>> }>; files?: Partial<FileStore> }): RunDeps` (the mock adapters with single methods replaced; `wait` records into `world.waits` and returns at once), and `startedRun(world, book, job, runId?)`: `addJob`, claim, open a stage, answer a `PartContext`.

- [ ] **Step 1:** Write the tests: each kind of part on the mocks, with the rows and the file it leaves; waits `[2000, 8000]` and three `provider_calls` rows on an outage that ends in `provider_down`, two waits when the third try works, none for `provider_refused` and `provider_timeout`; unsafe then safe is `done` with two draws; unsafe twice is `blocked` and `files.put` was never called; a check in outage is `failed` and `put` never called; a failed new picture on an approved page leaves the picture, the approval, and the `approved` book; a part with no picture is marked `failed`; an old picture's file is gone after a new one; a save refused because the job was cancelled, taken by another run, or its book deleted while the call was out leaves no new file and throws `JobEnded`; a failed removal does not fail the part; the three answers that do not fit; a rewrite whose check fails changes neither the words nor the notes; a character's change is saved only with its picture; no address and no story word in the job's progress after a story.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. If `make-part.ts` passes 250 lines, put the words parts (story, check, words) in `make-words.ts`.
- [ ] **Step 4:** Run the `stages` folder, lint, typecheck. Expected: PASS.
- [ ] **Step 5:** Commit `feat(making-job): making one part, its tries, and the picture check`.

### Task 5: The runner

**Files:**
- Create: `packages/story-engine/stages/run.ts`
- Test: `packages/story-engine/stages/run.test.ts` (whole books and every row of the design's failure table), `packages/story-engine/stages/run-again.test.ts` (crashes, two runs, cancel, credits)

**Interfaces:**
- Consumes: Tasks 1 to 4.
- Produces:

```ts
export type RunResult = { result: "done" | "failed" | "stopped" };
export function runJob(deps: RunDeps, run: Run, signal?: AbortSignal): Promise<RunResult>;
```

**Behaviour:**

- Claim; null → `{ result: "stopped" }`. Then each phase of `PHASES` in order: read the job afresh; if it has waiting parts of the phase, open a stage row, make them (three at a time in `pictures` and `voice`, one at a time otherwise; the `story` and `characters` phases stop at the first part not made), close the stage. Then `judge`, on every phase, also one with no waiting part, so a run that comes back after a crash still fails a job whose fatal part was already marked. A failure code → `endJob` failed, with a message built only from the phase, part, and code.
- `output` of a stage is `{ made, failed, blocked }`. Its status is `failed` when it has parts and none was made, or when `judge` failed the job on it; else `done`.
- After the last phase: `endJob` done, always with the run, so a run that lost the job ends nothing.
- One part throwing (`JobEnded`, `job_ended`, or our own error) aborts the others through a signal joined to the caller's (`AbortSignal.any`), and all are waited for before the runner returns or throws. `JobEnded` and `job_ended` → `{ result: "stopped" }`, nothing written. Our own error → logged as `run_error` with `codeOf`, and thrown as `RunError`: message `<class> <code>`, its stack the first error's lines that start with `at`, no `cause` (Review Focus 5). An own error wins over a `JobEnded` from a part it aborted.

- [ ] **Step 1:** Write `run.test.ts`: Bible and character stories at 6 and 14 pages: the kinds of provider call in order (story, check, characters, cover, pages, voices), the book `in_review`, every file under `books/<id>/`, the number of files in the store equal to those the book names, one stage row per phase, all calls `done`; the 14 page book never has more than three pictures out at once and never two characters. Each row of the design's table "When a part cannot be made", with the book's state, the job's code, and the credits calls. `characters`: a page that fails keeps its old picture; no page → failed; a character that fails → failed and its old look kept. The four small kinds, done and failed, including `page_words` done when the voice fails and `narration` failed only when no page could be read.
- [ ] **Step 2:** Write `run-again.test.ts`: stopped after each kind of part (`files.put` or an adapter's method that throws our own kind of error once, or hangs), a second run finishes and no part that was done is made again (count the calls by input); two runs of one job: the older one, let go after the newer has claimed, writes nothing and its file is gone; cancel while a page's call is out, then carry on and finish with nothing made twice; a carry on that then fails refunds the first job, once; a character blocked, then try again: a new story, new character rows, the old files gone; after an outage: the same story, `writeStory` called once in all; all pages and the cover approved while the voices are made → `approved`; an abort signal → `stopped` and the job still open; **an error whose message and `cause` hold "Hannah" and an address**: neither is in the thrown error (`message`, `stack`, `cause`), the logs, or any row of `jobs` and `job_stages`; after a whole book, a search of `jobs` and `job_stages` for the title, a character's name, a page's words, `http`, and `memory:` finds nothing, except names and looks in a `characters` job's progress.
- [ ] **Step 3:** Run. Expected: FAIL.
- [ ] **Step 4:** Implement `run.ts`.
- [ ] **Step 5:** Run the `stages` folder, lint, typecheck. Expected: PASS.
- [ ] **Step 6:** Commit `feat(making-job): the runner that works through a job and can be started again`.

### Task 6: The sweeper

**Files:**
- Create: `packages/story-engine/stages/sweep.ts`
- Test: `packages/story-engine/stages/sweep.test.ts`

**Interfaces:**
- Consumes: Tasks 1 to 5; `World.runs.looks`, `World.clock`.
- Produces: `export function sweepJobs(deps: JobDeps & { runs: Runs }): Promise<{ looked: number; restarted: number; failed: number }>;`

**Behaviour:** every open job, oldest `updated_at` first, one at a time, each in its own `try` so that one that throws is logged (`sweep_failed`, `codeOf`) and the rest are still looked at. No lock is held while `runs.look` or `runs.start` works.

- No `run_id`: `updated_at` two minutes old or more → `launchJob`, the count unchanged; still not started and `created_at` 24 hours old or more → `endJob` with `run_lost`.
- A `run_id`: `alive` → nothing. Ended less than two minutes ago → nothing; `endedAt` null counts as long ago. `failed` → `endJob` with `run_failed`. `lost` → with fewer than three resumes: `changeJob` (allowed only while the job is open with the same `run_id` and count) does `restJob`, state `queued`, `run_id` null, `resumes` + 1; then `launchJob`. With three: `endJob` with `run_lost`.
- Each `endJob` here passes the run it looked at, so a job that moved on meanwhile is left alone.

- [ ] **Step 1:** Write the tests, one for each line above, with the edges at exactly two minutes, three resumes, and 24 hours; a job whose `look` throws does not stop the next; a restarted job, run with its new count, finishes the book and makes nothing twice, and the old run is `stopped`; a failed sweep refunds.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the `stages` folder, lint, typecheck. Expected: PASS.
- [ ] **Step 5:** Commit `feat(making-job): the sweeper that finds lost jobs`.

### Task 7: What a screen reads

**Files:**
- Create: `packages/story-engine/stages/read.ts`, `packages/story-engine/stages/index.ts`
- Test: `packages/story-engine/stages/read.test.ts`

**Interfaces:**
- Consumes: Tasks 1 to 5.
- Produces:

```ts
export type StepView = { state: "waiting" | "making" | "done" | "done_with_gaps"; done: number; of: number };
export type PictureView = { state: "waiting" | "drawing" | "ready" | "failed"; picture: { key: string; url: string } | null };
export type Making = {
  jobId: string; kind: "book" | "characters"; mode: Progress["mode"];
  status: "making" | "stopped" | "failed" | "done"; failureCode: FailureCode | null;
  steps: { story: StepView | null; characters: StepView | null; pictures: StepView | null; voice: StepView | null };
  cover: PictureView; pages: (PictureView & { pageNumber: number })[];
  cancel: { allowed: boolean; creditsBack: boolean };
  next: { action: "carry_on" | "try_again" | "missing_pictures"; priceCode: PriceCode | null } | null;
};
export function getMaking(deps: { db: Db; files: FileStore }, asked: Asked): Promise<Making | null>;
export type OpenPart = { open: JobKind | null; failure: FailureCode | null; lastTryFailed: FailureCode | null; newPictureFree: boolean };
export type OpenParts = { cover: OpenPart; pages: (OpenPart & { pageNumber: number; wordsFailure: FailureCode | null })[] };
export function getOpenParts(deps: { db: Db }, asked: Asked): Promise<OpenParts | null>;
```

**Behaviour:**

- `getMaking` is about the newest `book` or `characters` job. Null when the book is not this account's or has had none. It reads the job before the book, so a picture is never said to be further back than it is. It writes nothing.
- **A whole `book` job:** steps and pictures are counted from the book, so a carry on shows what was already there. Story is 1 of 1 once the pages are there and, for a Bible story, checked. Pictures count the cover as one. While a `story` part is not done, every other step is `waiting` at 0 (characters 0 of 0) and every picture `waiting`, whatever an old story left behind; pages are 1 to `pageCount` even before there is a story.
- **A `characters` job:** steps count its parts; story and voice are null. **Missing pictures:** only the pictures step is not null, counted from the book. A picture of a `characters` job is `ready` once its part is done, else what its part says; one not in the list shows what the book has.
- A step's state: all made → `done`; the job is open and a part of it is `making`, or some are settled and some waiting → `making`; open and none begun → `waiting`; otherwise, with none waiting in an open job or the job ended: some made or tried → `done_with_gaps`, none → `waiting`.
- `picture` only when `ready`, its address from `files.urlFor` for an hour. `failed` and `blocked` are both `failed`.
- `cancel.allowed` while the job is open; `creditsBack` when besides `chargedJobId` is set and `picturesStarted` is false.
- `next`, only when the job has ended: whole `book` and book `failed` → `nextBookJob` (its action and price); `characters` failed or cancelled → `nextCharactersJob`; otherwise, book `in_review` with missing pictures → `missing_pictures`, price null; else null.
- `getOpenParts`: `open` is the kind of the open job that touches the part. `failure`: the code of the newest ended job's part for that picture when it did not end `done`, only while the picture is not `ready`. `lastTryFailed`: the same code when the picture is `ready`, until a newer try is done. `wordsFailure`: the newest `page_words` job of the page, if it failed. `newPictureFree` is `isPictureFree`.
- `index.ts` exports: the start functions and `cancelMaking`, `launchJob`, `runJob`, `failRun`, `sweepJobs`, `getMaking`, `getOpenParts`, `noCredits`, and the types an app needs. Not the test helpers.

- [ ] **Step 1:** Write the tests: `getMaking` taken inside an adapter's method at each step of a real run moves forward as the design says; the same after a cancel before the pictures, a cancel after, a failure, `passage_missing` (next null), one missing page (next `missing_pictures`), a `characters` job in each state, and a try again that writes a new story (nothing of the old one shown as ready); another account gets null; what `next` says is what the start then does and charges, for each of the actions; `getOpenParts` for each field, and gone after a picture is made.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the `stages` folder, lint, typecheck. Expected: PASS.
- [ ] **Step 5:** Commit `feat(making-job): what the making and the review screens read`.

### Task 8: The worker, the app's side, and the script

**Files:**
- Create: `apps/creator/src/trigger/{runs,worker,make-book,make-part,sweep-jobs}.ts`, `apps/creator/src/server/making.ts`, `apps/creator/src/scripts/making.ts`
- Modify: `apps/creator/trigger.config.ts`, `packages/shared/lib/env/{schema,index,env.test}.ts`, `.env.example`, root `package.json`
- Test: `apps/creator/src/trigger/{runs,tasks}.test.ts`, `apps/creator/src/trigger/ping.test.ts` (its config tests gain the new lines), `apps/creator/src/server/making.test.ts`

**Interfaces:**
- Consumes: `@swistory/story-engine/stages` (Task 7's `index.ts`).
- Produces: `triggerConfigured(): boolean` in `@swistory/shared/env`; `triggerRuns: Runs`; tasks `make-book`, `make-part`, `sweep-jobs`; in `src/server/making.ts` the ten starts, cancel, and reads of the design's section 8 as `startBook(asked)` and so on, with the deps filled in; `npm run making -- <command>`.

**Behaviour:** the Trigger.dev docs for the pinned version are in `node_modules/@trigger.dev/sdk/docs/` (`triggering.mdx`, `idempotency.mdx`, `concurrency.mdx`, `runs.mdx`, `tasks/overview.mdx`, `tasks/scheduled.mdx`, `config/`). Read the part you use before you write it.

- `runs.ts` (no `server-only`: the worker imports it too): `start` is `tasks.trigger(task, { jobId, resumes }, { idempotencyKey })` with the key from `idempotencyKeys.create(["making", jobId, String(resumes)], { scope: "global" })`, because a plain string is scoped to the run when the sweeper triggers. `cancel` is `runs.cancel`. `look` is `runs.retrieve`: `FAILED` and `TIMED_OUT` → ended, failed; `CRASHED`, `SYSTEM_FAILURE`, `EXPIRED`, `CANCELED`, `COMPLETED` → ended, lost; every other status → alive; a `NotFoundError` → ended, lost, with no time; any other error is thrown. `endedAt` is `finishedAt ?? expiredAt ?? updatedAt`. The payload type is exported from here, and tasks are named by string so the app does not bundle them.
- `worker.ts`: `workerDeps()`: `getDb()`, `getBookFiles` (a sample key's address there is `mock:<key>`; nothing on the worker opens one), `resolveProvider(capability, providerEnv())`, `noCredits`, `triggerRuns`, a `wait` on `node:timers/promises`, the log through Trigger.dev's `logger`.
- The tasks hold no logic: a Zod parse of the payload (`{ jobId: uuid, resumes: int >= 0 }`), then `runJob(workerDeps(), { jobId, resumes, runId: ctx.run.id }, signal)`; `onFailure` → `failRun`. `make-book`: `concurrency: { total: 5 }`, `maxDuration: 3600`. `make-part`: `{ total: 4 }`, `900`. `sweep-jobs`: `schedules.task`, cron `*/5 * * * *`, `ttl: "5m"`, `maxDuration: 240`, one attempt, `concurrency: { total: 1 }`.
- `trigger.config.ts`: `additionalFiles({ files: ["../../packages/story-engine/sample/files/**"] })` beside `ffmpeg()`, `legacyDevProcessCwdBehaviour: false`, `processKeepAlive: true`. Before the last, look for state our code keeps between runs and say in the report what you found.
- `making.ts` starts with `import "server-only"`, uses `bookFiles()` for addresses, `runs: triggerConfigured() ? triggerRuns : null`, and logs with `console.error`/`console.info`, fields only. It imports nothing that needs a request (`next/headers`, `./gate`). `TRIGGER_SECRET_KEY` joins `.env.example` in the Trigger.dev block, whose comment about item 6 goes.
- The script: `start <email>`, `watch <bookId>`, `cancel <bookId>`, `again <bookId>` (carry on or try again), `missing <bookId>`, `picture <bookId> <page>`, `characters <bookId>` (a small change to the first character's look), `again-characters <bookId>`. No or a wrong command prints the list and exits 1. `start` makes a draft from `sampleBook`'s choices for the account with that email (it must exist), starts it, prints the book's id, and watches. `watch` asks `getMaking` every two seconds and prints a line only when it changed: status, steps as n of m, then next. It prints ids, states, and codes only, and closes the database at the end. The root line: `"making": "tsx --conditions=react-server --tsconfig apps/creator/tsconfig.json --env-file-if-exists=apps/creator/.env.local apps/creator/src/scripts/making.ts"`.

- [ ] **Step 1:** Write the tests. `runs.test.ts` with `@trigger.dev/sdk` mocked: the key's parts and scope, every one of the run statuses in the SDK's list, the 404, another error thrown. `tasks.test.ts`: with the stages and `worker` mocked, each task calls `runJob` with the job's id, its count, and its run's id, and the failure hook calls `failRun`; ids and limits; a bad payload throws; the task options are read from the object given to a mocked `task()`. `making.test.ts` on the test database (`@/testing/db`) with a fake `triggerRuns`: a start for the account's own book, `not_found` for another's, `not_switched_on` with no key, `getMaking` after it. `env.test.ts`: set, unset, empty. `ping.test.ts`: the config's new lines.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run apps/creator packages/shared/lib/env tests`, and beside it lint and typecheck. Expected: PASS. Run `npm run making` with no command (prints the list, exit 1), which proves that every import resolves with no env values.
- [ ] **Step 5:** Prove the script and the runner's bundle without services, in the scratch folder and not committed: bundle `src/trigger/make-book.ts` with the repo's `esbuild` for Node and see that it holds the Bible's files as chunks and no `server-only`.
- [ ] **Step 6:** Commit `feat(making-job): the worker's tasks, the functions the screens call, and the script to try them`.

### Task 9: The context files and the whole check

**Files:**
- Modify: `packages/story-engine/AGENTS.md`, `apps/creator/AGENTS.md`, `packages/shared/AGENTS.md` (the env line only), root `AGENTS.md` (the `npm run making` line in Commands, and `stages` in the Layout row for `packages/story-engine`)

- [ ] **Step 1:** Add only what this item adds: the `stages/` row and `store/making.ts`; the conventions that a later item must know (all job writes go through `changeAsRun` or `endJob`; items 10 to 12 change adapters and not stages; item 13 replaces `noCredits`; the lock order; failure messages carry no provider text); the creator's `src/trigger/*`, `src/server/making.ts`, and the script; that `src/trigger` files must not import `server-only`; `triggerConfigured()`.
- [ ] **Step 2:** Run, side by side: `npm run lint`, `npm run typecheck`, `npm run test`, and then `npm run build`, `npm run db:check`. Expected: all pass; `git status` shows no migration.
- [ ] **Step 3:** Commit `docs(making-job): the context files for the making job`.

The `CHANGELOG.md` line, the roadmap row, and the PR belong to the terminal session. The handoff file is written by the controlling session after the final review.
