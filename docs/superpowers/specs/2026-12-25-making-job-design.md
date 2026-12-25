# The making job

Roadmap item 6. Written 2026-12-25 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent. Everything else was decided by the engineer in the brainstorm of 2026-12-25, or comes from the direction design, the roadmap, or the book contract design (`2026-12-24-book-contract-design.md`, "the contract" below).

## 1. Why

Making a book takes minutes: a story, up to four characters, a cover, up to 14 pages, and a voice. The grown-up is told "You can leave this page", and that has to be true. So the work runs in the background, saves each part as it is made, survives a crash, and can always say how far it is.

Items 9 to 12 build on this one. Item 9 shows the progress and presses the buttons. Items 10, 11, and 12 put real providers behind the same calls. None of them should have to change how the job works.

## 2. Goals, non-goals, anti-goals

**Goals**

- Starting the job on mocks fills the sample book page by page, with progress that a screen can read at any moment.
- One bad picture never throws away the good ones.
- A crash or a restart of the worker loses at most the parts being made at that moment.
- Every job ends: done, failed, or cancelled. Nothing says "Being made" forever.
- All the logic is tested with no Trigger.dev, no keys, and no outside database.

**Non-goals**

- Any screen, route, or server action. Items 8 and 9 build those on the functions in section 8.
- Moving credits. Item 13 does; this item leaves the two marked places it plugs into (section 7).
- Real providers, prompts, and styles (items 10 to 12). Drawing the title on the cover (item 9). Email when a book is ready. Video.
- A migration. The tables from item 2 are enough. If the builder finds they are not, it stops and says so.

**Anti-goals** (a failure even if it works)

- A picture that did not pass the safety check is saved anywhere, or shown.
- A Bible story reaches the grown-up without the faithfulness check having run.
- A job that ended keeps spending money.
- The grown-up is charged twice for one book, or charged for one that failed.

## 3. Approaches

The engineer picked the first.

1. **One background run per job (picked).** One run works through the steps and saves each part at once. A new run skips what is saved. The logic is plain code in `packages/story-engine/stages`; the Trigger.dev tasks only call it. The cost: the steps of one book share one worker, so a crash interrupts the whole book until it is started again.
2. **A parent run with a child run per step,** as SwiVerse does. Each step has its own worker and limits, which suits heavy video work. Here the steps mostly wait for a provider, and it brings more to keep in step, more to cancel, and logic that only a live worker can test.
3. **A run per picture.** The best isolation, and the most moving parts: runs that finish together must agree on who closes the book.

**Progress** is read from our database by a screen that asks every two seconds or so. Trigger.dev's own live updates were turned down: they need an access token in the page and make a second version of the truth.

**The database is the truth.** Trigger.dev does not call a task's failure or cancel code when a worker crashes or when a run is cancelled while it waits. So no state depends on that code running, and a sweeper (section 6) looks for lost jobs.

## 4. Where things live

| Folder | Holds |
|---|---|
| `packages/story-engine/stages/` | Everything that decides: starting, running, ending, cancelling, sweeping, and reading progress. No import of Trigger.dev. |
| `packages/story-engine/store/` | New functions in one new file, and their export line (the contract, section 9, allows this). |
| `apps/creator/src/trigger/` | Three thin tasks: `make-book`, `make-part`, `sweep-jobs`. |
| `apps/creator/src/server/making.ts` | Server only. Gives the functions of section 8 the real database, files, and Trigger.dev, for items 8 and 9 to call. |

**What the item owns, widened (my call).** The roadmap gives it the first and third. It also needs the other two, `apps/creator/trigger.config.ts`, one env value (section 9), and one try-out script (section 10). Item 7, the only other open item, owns none of them.

## 5. What a job does

### The kinds

All use one runner. A job is **a list of parts** worked through in order; the kind only decides the list.

| Kind | Parts, in order | Task |
|---|---|---|
| `book` | story, faithfulness check (Bible story only), each character, the cover, each page's picture, each page's voice | `make-book` |
| `characters` | each changed character, the cover, each page's picture | `make-book` |
| `page_picture` | one page's picture | `make-part` |
| `cover` | the cover's art | `make-part` |
| `page_words` | one page's new words with their check, then that page's voice | `make-part` |
| `narration` | the voice of every page, or of one, whose narration in the account's voice is missing or stale | `make-part` |

- The cover comes before the pages **(my call)**, so My books has a picture early. Pages and voices are made three at a time **(my call)**; the rest one at a time.
- The two tasks have their own queues **(my call)**, so a grown-up waiting for one picture is not behind other people's whole books.
- The parts are stored in `jobs.progress` (its shape is this item's): each with its kind, its page or character, and a state of `waiting`, `making`, `done`, `failed`, or `blocked`. A `book` job starts with only the story and the check; the rest are added when the story is saved.
- Each of the five stage kinds that runs writes a `job_stages` row: the check belongs to `story`, the cover to `cover`, a rewrite to `story`. A second run of the same job writes the next `attempt`. Its `output` is a short summary (what was made, what failed), never words, files, or addresses.

### Each part

- **Story.** For a Bible story, `lookUpPassage` with the book's reference and translation gives the words. Not found: the job fails with `passage_missing`. Then `writeStory` and `saveStory`.
- **Faithfulness check.** The passage's words and every page's words, then `setFaithfulness`. If it cannot be run, the job fails **(my call)**: no picture has been made yet, so little is lost, and an unchecked Bible story is an anti-goal.
- **A picture** (character, cover, or page). Call the provider, run the picture check on the answer, and only then read the bytes, put them in the file store, and save them to the book. Reference addresses are signed right before each call and never stored. A page gets every character's reference, as the contract has no list of who is on a page.
- **Voice.** `narrate` with the account's `voiceId` setting and the book's language, then `saveNarration` with the words that were read.
- **New words.** `rewritePage`; for a Bible story the check runs on the book with the new words in place. Both must work before either is saved, so a failure changes nothing. The new notes replace that page's notes only, so two rewrites side by side cannot undo each other.

**Saving a part, marking it done, and checking that this run may still write are one transaction.** The transaction refuses when the job is not `running` or its `run_id` is another run's. Then the file just stored is removed and the run stops. This is what makes a cancel, a deleted book, or two runs of one job safe. Locks go account, book, job, as the repo's rule says. No transaction is open while a provider works. Files no longer used are removed after the save; a failed removal is logged and does not fail the job.

### When a call goes wrong

- `provider_unavailable`: tried up to three times in all, waiting about 2 and then 8 seconds **(my call)**. Every other code is not tried again; that is the contract's rule.
- The picture check says unsafe: drawn once more, and if that is refused too, the part is `blocked` **(my call)**. The bytes are never stored.
- The picture check itself fails: the picture counts as failed. Never as safe.
- `job_ended`: the run stops quietly and writes nothing.

### When a part cannot be made

| Part | What happens |
|---|---|
| Story, check | The book fails. |
| Any character | The book fails **(my call)**: the pages would be drawn without that character's look, and no page has been drawn yet. |
| The cover | The book goes on. The cover is marked. |
| Some pages | The book goes on. Those pages are marked. |
| Every page | The book fails. |
| Voice, any or all | The book goes on. A page can be read without a voice. |

"Marked" means the picture state `failed` or `blocked`. The contract already refuses to approve such a page or cover, so a child never sees the gap. The grown-up tries it again at no charge.

**A page, cover, or character that already has a ready picture keeps it, and keeps its approval, until the new one is saved (my call).** So a "New picture" that fails changes nothing, and the book stays on its shelf until there is something new to check. The picture state `making` is set only where there is no ready picture. In a `characters` job a part that fails keeps its old picture, and the job fails only when a character cannot be drawn or no page could be.

A single-part job (`page_picture`, `cover`, `page_words`) whose main part fails is a failed job. `page_words` is done once the words are saved, even when the voice then fails. `narration` is failed only when no page could be read.

## 6. How a job starts, ends, and comes back

### Starting

In one transaction: lock the account and the book, refuse if not allowed, write the job as `queued` with its parts, charge (section 7), and move the book to `making` when the kind is `book`. After it commits, start the run with an idempotency key made from the job's id and its count of resumes, and save the `run_id`. If Trigger.dev cannot be reached, the job stays `queued` and the sweeper starts it, so the grown-up sees no error.

A start is refused, as an answer and not a throw:

- `not_found`: no such book, or not this account's.
- `busy`: an open job touches the same thing. A `book` or `characters` job touches everything. The rest, and a missing pictures job, touch only the pages and the cover in their list of parts. So pictures for three different pages can be made at once. A `narration` job for the whole book touches every page.
- `wrong_state`: `book` needs a `draft` or `failed` book, or the "missing pictures" case below; every other kind needs `in_review` or `approved`.
- `nothing_to_do`: every part is already there. Not for a `failed` book: a job that ended after its last part was saved leaves a whole book in `failed`, so its next job starts with an empty list, is free, and moves the book to `in_review` at once **(my call)**.
- `not_switched_on`: `TRIGGER_SECRET_KEY` is not set.
- `not_enough_credits`: from item 13, through the charge.

### Ending

One function ends a job, and only the first caller wins. In one transaction: the job's state with its failure code, parts still `making` back to `waiting`, open `job_stages` and `provider_calls` rows closed, the book's state, and the refund when there is one.

- A `book` job that is done moves its book to `in_review`. If the grown-up approved every page and the cover while it was being made, the book then becomes `approved` **(my call)**.
- A `book` job that fails or is cancelled moves its book to `failed`, the only state the contract has for it. A screen tells the two apart by the job (section 8).
- The other kinds never change the book's state themselves; the store's rules do.

Failure codes: `passage_missing`, `provider_down` (still unavailable after the tries), `provider_refused`, `provider_problem` (every other provider error), `picture_blocked`, `run_lost`, `run_failed` (our own code threw). `failure_message` is for us: no words from the book, no addresses.

### Cancel

The grown-up can cancel a `book` or a `characters` job. The single parts take seconds and have no cancel **(my call)**.

- The database is written first, by the ending function; then the run is cancelled at Trigger.dev, best effort. A call already sent may still cost money; its answer is thrown away.
- **Before the first picture starts: all the credits come back. From then on: none do,** and nothing made is lost. The first picture is the first one this job draws, whichever that is. Right before it, the runner sets `picturesStarted` in `progress` under the job's lock, so a cancel and that moment cannot cross.
- **A carry on starts with `picturesStarted` already set,** since the pictures it was charged for have started. So cancelling a carry on never gives credits back, and what follows it is always another free carry on.

### Carry on, try again, missing pictures

All three are a new `book` job that makes only what is not there: no pages means write the story; a Bible story with null `faithfulness` means check it; then every character, cover, page, and narration that is missing.

| | When | Charged |
|---|---|---|
| **Carry on** | The last `book` job was cancelled after its pictures started | No |
| **Try again** | The last `book` job failed, or was cancelled before its pictures | As a new book |
| **Missing pictures** | The book is `in_review` with a cover or pages that have no picture | No. One press for all of them **(my call)**. The book stays `in_review` while it runs. |

- Trying again is charged in full although it reuses parts, because the failure gave everything back.
- **Try again after a character was refused or blocked writes a new story from the same plan** (the engineer's call), and everything after it. The saved story would send the same description and fail the same way. The old story's files are removed. After any other failure, an outage above all, the saved story is kept.
- **After `passage_missing`** trying again cannot help, so `next` is nothing **(my call)**. Item 8 checks the reference before it starts a book, so this should not be seen.
- **The missing pictures job** touches only the cover and pages in its list, so it can fail without harm to the rest, and never changes the book's state.
- **A `characters` job** is continued by `continueCharacters`, which works out which of these it is. Both copy the old job's changes and its list, since "missing" cannot tell an old look from a new one:
  - cancelled after its pictures started: carried on from the parts not yet done, free;
  - failed, or cancelled before its pictures: tried again with every part to do, and charged.
- **The new names and looks wait in the job (my call),** in `progress`, and each is saved to its character in the same transaction as that character's new picture. So a job that fails or is cancelled first leaves the old look with its old picture, and the two never disagree.
- **Pages or a cover that a finished `characters` job could not redraw** keep their old picture, and a new one is free until it is made: the redraw was paid for.

### The sweeper

`sweep-jobs` runs every five minutes and repairs what it finds, one job at a time, with no lock held while it asks Trigger.dev:

- `queued` with no `run_id` for two minutes: start it again.
- Open, and its run ended without ending the job: when the run crashed, was lost, expired, or was cancelled from outside, start a new run, at most three times, counted in `progress`; then fail it with `run_lost`. When the run failed or timed out, fail it with `run_failed`.
- A run that ended less than two minutes ago is left alone.

A new run takes the job over by writing its own `run_id`, and carries on from the parts not yet done. An error our own code throws is tried again by Trigger.dev (three attempts, as the config says) and carries on the same way; after the last, the task's failure hook ends the job with `run_failed`.

**An account being deleted.** The delete action refuses while a job is open. A start needs the account's row, locked, and every save needs the book's, so a job that slips in between stops by itself and removes its file.

## 7. Credits: the two places item 13 fills

The stages take a `credits` object with two functions, both called inside the job's own transaction, with the account already locked:

- `charge(tx, { accountId, bookId, jobId, priceCode })`: answers `ok` or `not_enough_credits`. On the second the whole start is undone.
- `refund(tx, { chargedJobId })`: gives back what that job was charged.

Until item 13 both do nothing and `charge` answers `ok`. The rules around them are this item's, and tested with a fake that writes down its calls:

- Price codes: `cost:book:<pageCount>`, `cost:characters`, `cost:new_picture`, `cost:new_cover`, `cost:rewrite`. `narration` is free: it has no price code.
- **Free:** carry on, missing pictures, a failed book with nothing left to make, and a `page_picture` or `cover` job whose target has no ready picture or was left undrawn by the last `characters` job.
- `progress.chargedJobId` names the job that was charged: this one, or, on a carry on, the first one. Null when nothing was.
- **A job that fails gives back what `chargedJobId` was charged,** whenever it fails, even after a carry on. A cancel gives it back only before the pictures started. A job is refunded once.

## 8. What items 8 and 9 call

In `apps/creator/src/server/making.ts`. Each takes the account's id, and checks that the book is that account's. The names are the builder's to keep or better; what they do is not.

| Function | Does |
|---|---|
| `startBook` | Create my story book, Try again, and Carry on: which one it is, is worked out, not told |
| `startMissingPictures`, `startPagePicture`, `startCover`, `startPageWords`, `startNarration` | Their job |
| `startCharacters` | Takes the changed names and looks and starts the job with them |
| `continueCharacters` | Carry on or Try again for the last `characters` job |
| `cancelMaking` | Cancels the open `book` or `characters` job |
| `getMaking` | The making screen's data, below |
| `getOpenParts` | For the review screen: which pages, and whether the cover, have an open job, the last failure of each, and whether a new picture is free |

`getMaking` answers from the database alone, in one call that is cheap to repeat:

- the job's id, kind, and `status`: `making`, `stopped` (cancelled), `failed`, or `done`, with the failure code;
- four steps for a book, as the mock shows: story, characters, pictures (the cover counts as one), and voice, each waiting, being made, done, or done with some missing, with how many of how many;
- the cover and each page: its number, its state (waiting, drawing now, ready, could not be made), and the picture's address when it is ready. `failed` and `blocked` look the same to a grown-up **(my call)**;
- `cancel`: whether it can be cancelled now, and whether the credits would come back;
- `next`: `carry_on`, `try_again`, `missing_pictures`, or nothing, each with its price code or free.

Screens write the words; this item gives them only values. For item 9 to know: a cancelled book reads as `failed` in My books, whose badge says "Could not be made". It should say "Stopped" and "Carry on", from the last job's state.

**Checking pages before the book is finished** works with no more code: `approvePage` does not ask for the book's state. The buttons that start a job wait until the book is made.

**Screening what the grown-up typed** is item 8's, before it calls `startBook`. The job does not screen it again.

## 9. The worker and its settings

- `trigger.config.ts`: the sample book's files go along to the worker (`additionalFiles`), because the mocks read them. Check that the Bible texts are in the bundle too. SwiVerse keeps the process alive between runs for a faster start; do the same if nothing in our code keeps state between runs.
- `TRIGGER_SECRET_KEY` joins the env module and `.env.example`, optional. It is the only new value. The Trigger.dev SDK reads it by itself; our code asks only whether it is set.
- With no R2 values the file store is in memory, and the app cannot see what the worker made (the contract, section 9). The try-out needs the dev R2 values, which are set on the engineer's computer.
- Logs carry ids, codes, and times. Never the idea, the plan, the story, or an address.

## 10. Trying it with no screen

A script, `npm run making -- <command>`, runs against the dev database from `apps/creator/.env.local` through the same functions the screens will call: make a draft of the sample book for an account given by email and start it, watch its progress line by line, cancel, carry on, try again, and redraw one page. It is how the terminal stage does its list, since no screen exists yet. `PROVIDER_PICTURE=mock:slow` makes the progress slow enough to watch, and `mock:fail` makes the step fail.

The mocks fail every call or none. For the tests of one bad picture among good ones, the tests give the runner their own adapters; the mocks do not change.

## 11. Tests

Built test first, on the in-process Postgres, the memory file store, and the mocks. A run is a plain function call; a crash is a run stopped in the middle and called again. What must be proved:

- **The whole book,** both kinds of story, 6 and 14 pages: the parts appear in order, `getMaking` changes as they do, and the book ends `in_review` with every file under its own keys.
- **Every row of the table in section 5,** and the retry rules, with the waits faked.
- **The safety check:** an unsafe picture is never in the file store; a check that fails is not a pass.
- **A character refused or blocked,** then Try again: a new story. After an outage: the same story.
- **Coming back:** stopped after each kind of part, a second run finishes the book and makes nothing twice.
- **Two runs of one job:** the older one cannot write and removes its file.
- **Cancel:** before the pictures, after, while queued, and while a call is out; then carry on.
- **Credits:** each row of section 6's table and each rule of section 7, including a carry on that then fails, and a job that never refunds twice.
- **Refused starts:** each reason, and two starts at the same moment.
- **Keeping the old picture:** a failed "New picture" on an approved page leaves the book approved.
- **The sweeper:** each case, with Trigger.dev faked.
- **The tasks** hold no logic: a test that each calls the runner with the job's id and its run's id.
- **Nothing private in the rows:** stage output and failure messages hold no story words, and neither they nor progress hold an address. The one exception is the new names and looks in the progress of a `characters` job, which go with the account.
- **The carry on rule:** cancel after the pictures, carry on, cancel at once: nothing comes back.

## 12. The terminal stage

On top of the shared steps. `TRIGGER_SECRET_KEY` (the dev key) must be set first; the engineer does that.

1. Start the dev worker and the script; make the sample book on `mock:slow` and watch it fill.
2. Cancel one after its pictures start, then carry on.
3. Run with `PROVIDER_PICTURE=mock:fail`: the failed state, the rows, and the code. Take the setting away and try again: the story is not written twice.
4. Stop the worker in the middle of a book and start it again: the sweeper picks it up within a few minutes.
5. Read the book in the dev database and its files in the dev bucket, and check that no file is left over.
6. A dry run of the deployment, to see that the sample's files and the Bible texts are in it. Nothing is deployed before item 15.

## 13. Left to the builder

- The files inside `stages/`, names, and types not fixed above; the Zod shape of `progress`, which is parsed on every read.
- Queue sizes, the time limits of a call and a run, and how a part's save and its mark share one transaction (store functions already accept one).
- How `getOpenParts` decides the last failure, as long as it is gone once the part has a ready picture.
- The context files: `packages/story-engine/AGENTS.md` and `apps/creator/AGENTS.md` get what this item adds.
