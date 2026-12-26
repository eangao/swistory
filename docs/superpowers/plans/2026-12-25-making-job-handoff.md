# Handoff: The making job (roadmap item 6)

From the cloud session (stage 1) to the terminal session (stage 2). Branch `feat/making-job`, started from `docs/making-job-design` with `origin/dev` merged in (it was already up to date). No PR was opened and nothing was merged.

Design: `docs/superpowers/specs/2026-12-25-making-job-design.md`. Plan: `docs/superpowers/plans/2026-12-25-making-job.md`. The plan was carried out with `subagent-driven-development`: a fresh subagent for each task, a review after each, and a review of the whole branch at the end.

## Decide first

**The sweeper's schedule may be refused.** `sweep-jobs` runs every five minutes, as the design says. Trigger.dev's docs for the pinned SDK (`tasks/scheduled.mdx`) say that an organization on a free plan cannot have a schedule that runs more than once an hour: creating or deploying it is refused, in dev too. If that is met, either the plan or the `cron` line in `apps/creator/src/trigger/sweep-jobs.ts` has to change. With an hourly sweep a lost job waits up to an hour to be picked up; nothing else depends on it.

## What was built

Everything in the design's sections 4 to 9:

- `packages/story-engine/stages/`: starting, running, ending, cancelling, sweeping, and reading a job, with everything outside given to it. `packages/story-engine/store/making.ts`: the four writes a job needs and no screen does.
- `apps/creator/src/trigger/`: `make-book`, `make-part`, `sweep-jobs`, and beside them `runs.ts` and `worker.ts`.
- `apps/creator/src/server/making.ts`: the eight starts, `cancelMaking`, `getMaking`, and `getOpenParts`, for items 8 and 9.
- `npm run making -- <command>` (`apps/creator/src/scripts/making.ts`). With no command it prints the list.
- `trigger.config.ts`: the sample's files go to the worker, and the process is kept between runs.
- This item's lines in the four context files.

**Left out:** nothing in the design. The `CHANGELOG.md` line and the roadmap row are not touched: stage 2 writes them.

**Migration:** none. **New dependency:** none. **New environment value:** `TRIGGER_SECRET_KEY`, the dev key, in `apps/creator/.env.local`. Unset, every start answers `not_switched_on`.

## Checks

Run on this branch, Node 24, on the last code commit:

- `npm run lint`: passes, no warnings.
- `npm run typecheck`: passes.
- `npm run test`: 132 files, 2407 tests, all pass.
- `npm run db:check`: passes. No migration was added.
- `npm run build`: passes.
- `npm run making` with no command and no env values: prints the list and exits 1, as meant.

The review of the whole branch also ran the code on a real Postgres 16 in this machine, since the tests' in-process database has one connection. It found that a start or a cancel could deadlock with a running job of the same book. That is fixed: the account is locked with `for no key update`, never `for update`.

On that Postgres, starting a picture for page 2 while the run of page 1's job claims it deadlocked in 58 of 60 rounds before, and in none of 60 after. A random mix of starts, cancels, carry ons, sweeps, stopped runs, failures, and approvals (14 seeds) ends with no job, book, or picture stuck, no double refund, and no file lost or left over. The probes are not in the repo; `stages/locks.test.ts` holds the lock.

## What this session could not see

Nothing has run on Trigger.dev, the dev database, or the dev bucket. The design's terminal list (section 12), with what to add:

- [ ] Set `TRIGGER_SECRET_KEY`, then start the worker (`npm run trigger:dev`). See that `sweep-jobs` is accepted.
- [ ] `npm run making -- start <email>` with `PROVIDER_PICTURE=mock:slow`: watch it fill.
- [ ] Cancel one after its pictures start, then `again`. **Cancel while pictures are being made,** then look for a file in the bucket that no row names: the tasks' `onCancel` waits for the run to clean up, for 30 seconds at most, and was only tested with a fake.
- [ ] `PROVIDER_PICTURE=mock:fail`: the failed state, the rows, and the code. Take it away and `again`: the story is not written twice. The worker reads env values once, so restart it after a change.
- [ ] Stop the worker in the middle of a book and start it again: the sweeper picks it up within a few minutes. The sweep runs at an offset inside its five minutes, and a run is left alone for two minutes after it ended, so up to about ten.
- [ ] Start pictures for two pages of one book at the same moment, and cancel during a save: no error 40P01 (deadlock) in the logs.
- [ ] Read the book in the dev database and its files in the dev bucket. No file is left over. After a crash (not a cancel) one file may be: a run that dies between storing a file and saving it cannot clean up, and nothing else removes it.
- [ ] A dry run of the deployment: the sample's files and the Bible's texts are in it. **From Windows look twice at the sample's files.** Trigger.dev's `additionalFiles` takes the leading `..` off a path by splitting it at `/`, so with Windows paths the files may land outside the build folder. Dev still works then, because the files are found by looking upwards; a deployment made from Windows may miss them.
- [ ] Look at a run in Trigger.dev's dashboard: the payload is a job id and a count, and no log or error holds a word of a story or an address.

## For the items that build on this

**Item 8 and 9 (the screens)**

- Pass the account's id from `requireAccount()`; the functions check that the book is that account's.
- `getMaking` gives a new signed address at each call. Keep the first address of each `key`, or every poll loads every picture again.
- `startCharacters` throws on a name or a look the contract refuses. Check the form first.
- Lock a page's editing while `getOpenParts` says a job holds it. An adult's own edit made during a rewrite is overwritten by it.
- A button that `next` offers can still be answered `busy` while a single picture is being made.
- The review screen takes its pictures from the book, not from `getMaking`: after a finished change of the characters, `getMaking` keeps saying that a page failed, also when a later single picture made it.
- A cancelled book reads `failed` in My books (the design's section 8).

**Items 10 to 12 (the real providers)**

- No stage should need a change. An adapter must stop when its `signal` aborts and keep to `timeoutMs`: the runner waits for every call before it ends.
- An adapter keeps `capability`, `provider`, and `model` as its own fields, not as getters of a class.
- **Before item 10, in `providers/recorded-call.ts`, which this item may not change:** its closing step writes by id, whatever the row's state is. A call that answers after its job ended reads `done` with the code `job_ended`; and if the account was deleted in between, the answer's words are written back into a row that was just emptied. Closing only a row that is still `running` ends both.
- An answer refused as `invalid_output` records no cost, although a real provider may have charged.
- `readMadeFile` has no time limit of its own. An address that hangs holds its place until the run's limit.
- Text the database cannot store (a null character, half a character) is refused in an answer, but not in a provider's request id or error message.

**Item 13 (credits)**

- Replace `noCredits` in `src/server/making.ts` and `src/trigger/worker.ts`. `charge` and `refund` run inside the job's transaction with the account already locked. Lock the account with `no key update`, never `for update`.

**Deleting an account** (item 3's code, not touched here) refuses while a job is open, removes the books one by one, and takes the account's row last. Only a book made and started in another tab between its last check and that last step could still have a run then; the two could deadlock, and Postgres would stop one of them. Read in the code, not tried, and very unlikely.

**Whoever changes `jobs.progress`:** it is parsed on every read, so a new field needs a default, or an old row blocks its book.

**A guard worth having in `tests/`,** which this item does not own: that nothing in `src/trigger` brings in `server-only`. The tests replace that package with an empty one, so only the worker would show it. A bundle made here by hand had none.

## Calls made without the engineer

The 17 calls made while planning are in the plan under "Calls made by the builder". The ones most worth a look:

- `startBook` after `passage_missing` is refused with `wrong_state`: trying again cannot find the passage.
- A `queued` job that cannot be started for 24 hours after it was made fails with `run_lost`, and its credits come back.
- Time limits of a call: story 5 minutes, picture 3, new words, the faithfulness check, and voice 2, picture check 1. `make-book` runs 5 at once, `make-part` 4.
- When every page fails, the job's code is the first failed page's.

Made while building:

- **A carry on never writes a new story,** also when a character was blocked just before the cancel. The character is tried again; if it is blocked again, the job fails, the credits come back, and Try again writes the new story.
- **A new file is kept when a save's outcome is unknown** (the connection dropped at the commit). The design says to remove it, but then a ready picture could be left with no file.
- **An answer with text the database cannot store** is `provider_problem`, not a crash.
- **The run proves that it still owns the job before every provider call,** tries included, so an old run spends nothing.
- **A rewrite whose words were saved is done,** also when its run then dies before the voice.
- **The sweeper's `restarted`** counts only jobs it gave a run.
- **A lost single picture** shows the job's code in `getOpenParts`, as its part has none.
- **A run that waits and is never picked up** (no worker running) counts as alive. A single picture has no cancel, so with no worker it holds its page, and blocks deleting the account, until Trigger.dev lets the run expire.
- Trigger.dev's docs were read from the installed SDK (4.7.6), as the website is not reachable from here.
- The commits carry the trailer of the session that made them, so some name another Claude model than the plan's line.

## Known and left

Small things the reviews found and that need no change now: `parts.test.ts` is 511 lines and a few test helpers are copied between files; a stage's times come from the real clock and not the injected one; a cancelled job's open stages carry the code `cancelled`; a run id that could not be saved is logged as `start_failed`, as a run that never started is; the message of a failed missing pictures job may name a page when the cover gave the code; the sweeper counts a rewrite that it ends as done among its `failed`; the script finds an account only by its email exactly as stored.
