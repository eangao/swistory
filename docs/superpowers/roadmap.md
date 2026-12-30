# Roadmap

The start to finish roadmap for the new direction, in build order. The direction itself is in `specs/2026-12-24-new-direction-design.md`; read it first. Each item below gets its own brainstorm and design doc in `docs/superpowers/specs/`, written in a terminal session with the engineer, and its own plan in `docs/superpowers/plans/`. Mark an item done when its PR merges, with the date, the PR number, the design doc, and the plan.

Written 2026-12-24. Lines marked **(my call)** were chosen by the agent. The engineer can change any of them.

## How to read it

- **A wave** is a set of items that can be built at the same time, each on its own branch. A wave opens when the items it needs are merged into `main`.
- **An item** is one branch and one PR into `main`. Its design is written first, in a terminal session with the engineer. Then it is built in two stages: a cloud session builds it from that design, then a terminal session on the engineer's computer finishes it and opens the PR (the engineer's calls, 2026-12-24).
- **Needs** names the items that must be merged first.
- **`main`** is the only long-lived branch, and what is live (the engineer's call, 2026-12-28; before that it was called `dev`, and older designs, plans, and handoff files still say so). In this file, "dev" is the dev database and services.
- **Owns** names the folders the item may change. Two items in one wave never own the same folder. That is what makes them safe to run side by side.
- **Terminal** names what the terminal session does for that item, on top of the steps every item shares.

## Status

Status is one of: To do, Design ready, Cloud building, Ready for terminal, PR open, Done.

| # | Item | Wave | Needs | Status |
|---|---|---|---|---|
| 1 | Foundation | 0 | | Done (2026-12-24, #4) |
| 2 | The book contract, the schema, and the sample book | 1 | 1 | Done (2026-12-25, #8) |
| 3 | Sign in and the creator shell | 2 | 2 | Done (2026-12-25, #9) |
| 4 | Read mode | 2 | 2 | Done (2026-12-25, #10) |
| 5 | The Bible lookup | 2 | 2 | Done (2026-12-25, #11) |
| 6 | The making job | 2 | 2 | Done (2026-12-26, #12) |
| 7 | Downloads | 2 | 2 | Done (2026-12-26, #13) |
| 8 | Create and the story plan | 3 | 3 | Done (2026-12-27, #14) |
| 9 | Review, Cover, and Characters | 3 | 3, 6, 7 | Done (2026-12-27, #15) |
| 10 | Real words | 3 | 5, 6, 8, 9 | Done (2026-12-28, #16) |
| 11 | Real pictures | 3 | 6, 8, 9, 10 | Ready for terminal |
| 12 | The read-aloud voice | 3 | 6 | To do |
| 13 | Picture credits and payment | 4 | 3, 8, 9 | To do |
| 14 | swistories.com, first version | 4 | 3, 4 | To do |
| 15 | The real round and Release 1 | 5 | 1 to 14 | To do |
| 16 | Story video and Watch | 6 | 15 | To do |
| 17 | swiStories' own library | 6 | 15 | To do |
| 18 | Creators publish free books | 7 | 17 | To do |
| 19 | Membership and creator earnings | 8 | 18 | To do |

Release 1 is items 1 to 15: a parent makes a book on creator.swistories.com and their child reads it on swistories.com.

## The two stages of every item

### Before the stages: the design, in the terminal

The engineer decides what an item is, so its design is made with him (his call, 2026-12-24). A terminal session brainstorms the item with the engineer and writes the design doc, `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, on a `docs/<topic>-design` branch. The engineer approves the design, the item's row on that branch reads Design ready and names the design doc, and the session pushes the branch. It opens no PR.

The design does not have to be in `main` first (the engineer's call, 2026-12-25): a cloud session reads a pushed branch, and every PR and every merge runs `ci`, which costs money. The cloud session starts its `feat/<topic>` branch from the design branch, so the design reaches `main` inside the item's own PR. What must still be in `main` are the items the **Needs** column names. Designs for several items can be written ahead, one at a time.

A small docs change, such as marking an item Done, gets no PR of its own either: it is pushed on the next item's design branch and travels with that item **(my call)**.

### Stage 1, the cloud session: build it

The cloud session has no keys, no database, no browser on the real app, and no ears or eyes for pictures and sound. It does everything that needs none of those.

1. Start `feat/<topic>` from the pushed `docs/<topic>-design` branch and bring in `main` (`git merge origin/main`). Read the item's design doc and write the plan from it. The design is not redone: if it cannot be built as written, stop and say so in the handoff file.
2. Build test first, on the mock providers and the sample book.
3. Run the checks: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and `npm run db:check` when the schema changed.
4. Write the handoff file, `docs/superpowers/plans/YYYY-MM-DD-<topic>-handoff.md`:
   - what was built, and what was left out;
   - every call it made by itself ("my call");
   - the checks it ran, with their results;
   - what it could not see or do, as a list the terminal session works through;
   - any migration it added, by file name;
   - any new environment value, by name only.
5. Push the branch. **It does not open a PR** and does not merge.
6. Say in its last message that the item is ready for the terminal.

**Several items in one cloud session (the engineer's call, 2026-12-27).** One cloud session may build several items, one at a time and in the order it is given, when the design of each is pushed and the items each needs are in `main`. It finishes an item, steps 1 to 5 with its own branch and its own handoff file, and pushes it before it starts the next, so that a session that stops early loses only the item it was on. It uses no worktrees: one item is checked out at a time, and `npm install` runs again after each change of branch. An item that cannot be built as designed gets its handoff file saying so, and the session goes on to the next.

### Stage 2, the terminal session: finish it and open the PR

The terminal session runs on the engineer's computer, with `.env.local`, the dev database, a browser, and the engineer beside it.

1. Pick up the work: resume the cloud session in the terminal, or check out its branch and read the handoff file. Bring in `main` (`git fetch`, `git merge origin/main`), then `npm install`.
2. Apply any migration to the dev database, on the engineer's yes. Never to prod: prod gets it before the merge, on the engineer's yes.
3. Run the checks again on this computer.
4. Walk the item in a browser on the mock providers, at desktop width and at 360 wide, and do the item's own **Terminal** list below.
5. Fix what the walk finds, test first. Anything too big to fix here goes in the PR as left open.
6. Finalize: the `CHANGELOG.md` line, the item's row and section in this file, and the context files for what the item added.
7. Open the PR into `main`. Its body says what was built, what was walked and seen, what was not seen, and the calls made without the engineer. Watch `ci` go green.
8. Stop. The engineer merges.

The terminal session never spends real money without the engineer's yes in that session, and never pushes the local archive (`docs/archive/`).

## Rules for parallel work

These keep sessions from breaking each other. Both stages follow them.

1. **One item, one branch, one PR.** The branch is `feat/<item-topic>`, started from the item's pushed design branch with the newest `main` merged in. A cloud session may build several items in turn, each on its own branch (stage 1). No session pushes to `main`, and no session merges.
2. **Stay inside what the item owns.** If the work needs a change in a folder another open item owns, stop and write it in the handoff file. Do not make the change.
3. **Mock providers in the cloud.** Real providers run only in a terminal session, on the engineer's yes, and for the full run in item 15.
4. **One migration at a time.** Two branches that each add a Drizzle migration cannot both merge, because the migration journal conflicts. Item 2 creates the tables for all of Release 1 so that later items rarely need one. An item that still needs a migration says so in its design; only one such item is open at a time, and the terminal session makes its migration again on top of `main` right before the PR.
5. **Shared files take one small change each.** `CHANGELOG.md` gets one line under `[Unreleased]`. This file gets a change only to the item's own row and its own section. `AGENTS.md` and the nested context files get a change only for what the item adds. `package-lock.json` is never merged by hand: after bringing in `main`, run `npm install` again and commit the result.
6. **The contract is fixed.** The book's shape, the provider interfaces, and the sample book come from item 2. An item that needs the contract changed stops and says so; the change is its own small PR, merged before the item goes on.
7. **Terminal stages run one at a time.** The engineer sits with every terminal stage and merges every PR, so he is the limit, not the sessions. A whole wave may be built in the cloud before the first terminal stage starts (the engineer's call, 2026-12-27; the earlier limit of three open items was the agent's).

## What only the engineer does

- Creates the accounts: Supabase (dev and prod), Trigger.dev, Cloudflare R2, fal, Resend, PayMongo, Vercel. Sets the environment values.
- Says yes to each migration on dev, and on prod before a merge.
- Says yes to anything that spends real money.
- Listens and looks where a person must: the read-aloud voice, the pictures, a printed page.
- Confirms in writing, before item 14 starts, that swistories.com ships on the terms in section 10 of the direction design.
- Sets every price and number (kept out of this public repo). Prices are brainstormed after everything is built (the engineer's call, 2026-12-24). Until then every price, pack size, credit cost, and free allowance is a row in a prices table with a placeholder value, never typed in code or copy, so setting the real numbers later needs no code change. Nothing is sold for real money before that brainstorm.
- Merges every PR.

## Starting a cloud session

Paste this, with the item's number and name filled in:

```
Build roadmap item <N>, "<name>", from docs/superpowers/roadmap.md. You are
stage 1, the cloud session.

Read first: AGENTS.md, docs/superpowers/roadmap.md (the two stages, the
rules for parallel work, and item <N>),
docs/superpowers/specs/2026-12-24-new-direction-design.md, and the item's
design doc, docs/superpowers/specs/<design file>. Where the direction
design or the roadmap differ from AGENTS.md, they win.

The design is done: do not brainstorm it again. Follow the superpowers
flow from there: write the plan, build test first, review, verify. I am
not at the keyboard for questions: where the design leaves something to
the builder, make the call, mark it "(my call)" in the plan, and list
those calls in the handoff file. If the design cannot be built as written,
stop and say so in the handoff file.

Stay inside what item <N> owns. Use mock providers only. The design is on the
pushed branch docs/<topic>-design, not in main: fetch it, start feat/<topic>
from it, and merge origin/main in, before you read anything. When the checks
are green, write the handoff file, push the branch, and stop. Do not open a PR and do not merge: a terminal session
finishes the item.
```

## Starting the terminal session

In the terminal on the engineer's computer, resume the cloud session or start a new one, and paste:

```
Finish roadmap item <N>, "<name>", from docs/superpowers/roadmap.md. You are
stage 2, the terminal session. The cloud session's branch is feat/<topic>.

Read docs/superpowers/roadmap.md (stage 2 and item <N>'s Terminal list) and
the handoff file in docs/superpowers/plans/. Then do stage 2 in order: bring
in main, npm install, the migration on dev if there is one (ask me first),
the checks, the browser walk on mock providers at desktop and 360 wide, the
item's Terminal list, the fixes, the changelog line and the roadmap row,
and open the PR into main. Ask me before anything that spends real money.
Do not merge.
```

## Wave 0: the foundation (one item, alone)

### 1. Foundation

Move the repo onto the stack in section 6 of the direction design. Nothing else can start until this merges, because every later item stands on it.

- Remove Clerk, Upstash, Vertex, and the old Phase 1 stubs (routes, pipeline stubs, bring your own keys). The old schema files stay until item 2 rewrites them.
- Add Supabase Auth helpers, the Trigger.dev config, shadcn `base-nova`, GSAP, Resend, Vitest, real ESLint, and the `ci` workflow, following SwiVerse.
- Put the mock's colours, fonts, and radii into the `--swi-*` tokens.
- `npm run db:generate` and `npm run db:check` run with no database.
- Rewrite `AGENTS.md` and the nested context files for the new direction, with the two stages and the rules above.

The old planning files are not in the repo; they stay on the engineer's computer (`docs/archive/`, ignored there). There is nothing to move.

**Owns:** the whole repo.
**Done when:** a clean `npm install`, then lint, typecheck, test, and build are green in `ci`; the creator app shows a placeholder page in the new look; no old vendor is left in `package.json`.
**Terminal:** this item's cloud session started on the earlier prompt, so it may have opened its PR already; the terminal session then works on that branch and PR. A clean `npm install` on Windows; `.env.local` filled from the new `.env.example` with the dev Supabase values; `npm run dev` and a look at the placeholder page in the new colours and fonts, desktop and 360 wide; `npm run db:generate` with no database; the Trigger.dev dev worker starts if its account exists (if not, say so in the PR).
**Design:** `specs/2026-12-24-foundation-design.md`. **Plan:** `plans/2026-12-24-foundation.md`. **Handoff:** `plans/2026-12-24-foundation-handoff.md`.

## Wave 1: the contract (one item, alone)

### 2. The book contract, the schema, and the sample book

The one item every parallel item depends on. It fixes the shapes so that several sessions can build against them without talking to each other.

- The book's shape as Zod schemas and types: book, page, character, cover, narration with word timings, tap target, who can see it, the states (draft, making, failed, in review, approved).
- The tables for all of Release 1 in one migration: accounts, consent, books, pages, characters, narration, jobs and their stages, provider calls with cost, the ledger with both kinds of credits, prices, orders, device links, private links.
- One interface per capability (story plan, story, rewrite, faithfulness check, picture, picture safety check, voice, screen), the registry (`PROVIDER_<CAPABILITY>`), and a mock adapter for each.
- The sample book: its story, placeholder pictures, and a recorded narration with word timings, as files in the repo.
- A fake database for tests, as SwiVerse has.

**Owns:** `packages/shared/lib/db/`, `packages/story-engine/` (contract, providers, mocks, sample, store), and, because it runs alone, `packages/shared/lib/storage/`, `packages/shared/lib/env/`, and `.env.example` (the design, section 4).
**Done when:** a test makes the sample book through the mock adapters and reads it back in the book's shape; the migration applies cleanly to an empty database.
**Terminal:** apply the first migration to the dev database and read the tables back; run the sample book through the mock adapters into the real dev database; make the sample narration in a real voice on the engineer's yes (the cloud stage ships a silent placeholder), open the sample pictures and play the narration, the engineer checking that the timings fit the voice; row level security checked on dev if the item adds policies.
**Design:** `specs/2026-12-24-book-contract-design.md`. **Plan:** `plans/2026-12-24-book-contract.md`. **Handoff:** `plans/2026-12-24-book-contract-handoff.md`.

## Wave 2: five items side by side

All five need only item 2. Up to three open at a time.

### 3. Sign in and the creator shell

Sign in by email code or Google, consent to terms and privacy, the header with the four steps and both balances, My books (empty and filled), Settings, the landing page. Phone and desktop.

**Owns:** `apps/creator/` (sign in, shell, landing, My books, Settings, the sample and the creator's Read page, and a placeholder page each for Create and a book), `packages/shared/lib/auth/`, `packages/shared/lib/legal/`, and its own lines in the env module, `.env.example`, and `packages/ui/components/` (the design, section 4).
**Done when:** a new visitor signs in on the dev project and lands on an empty My books; a signed out visit to a creator page goes to sign in.
**Terminal:** the engineer sets the dev Supabase project's redirect addresses, the Google provider, and the email code template; a real sign in by email code and by Google; consent recorded in the dev database; sign out; a signed out visit redirected; an account deleted and its rows and files seen gone; every shell page at desktop and 360 wide; the stand-in on the reading pages swapped for Read mode if item 4 is merged.
**Settled in the terminal stage (the engineer, 2026-12-25):** the product is named swiStories, at swistories.com; deleting an account empties the typed text from its `provider_calls` rows and keeps their cost; somebody who refuses new terms can still delete their account (`/consent/delete`); the log is enough for a file that cannot be removed.
**Left for later:** the reading pages shipped with a stand-in, since item 4 was not merged. Item 4's terminal stage swapped it for Read mode.
**Before Release 1 (the engineer's call, 2026-12-24):** the terms and the privacy notice ship as drafts with two blanks, the name of the business that runs swiStories and the contact address. The engineer fills both and has the drafts reviewed before item 15 ends.
**Design:** `specs/2026-12-24-creator-shell-design.md`. **Plan:** `plans/2026-12-24-creator-shell.md`. **Handoff:** `plans/2026-12-24-creator-shell-handoff.md`.

### 4. Read mode

The reading screen as one shared component, fed by the book's shape: cover, pages, the end with Talk about it, page turn, gentle movement, the tap, Read to me with each word lit, reduced motion, tablet and phone. Built and tested against the sample book. The tap works as item 2's design fixed it (the engineer's call, 2026-12-24): a label always and a spot optional, the whole picture tappable when there is no spot.

**Owns:** `packages/ui/read-mode/`, and one dependency line in `packages/ui/package.json` (the design, section 4).
**Done when:** the sample book reads from cover to end on a phone and a tablet width, with the voice and the lit word in step.
**Terminal:** read the sample book from cover to end at 1024 by 768 and at 360 wide; the engineer listens with Read to me and checks the lit word against the voice; the page turn, the movement, and the tap by touch on a real Android phone; the same with the device's reduce motion setting on; if item 3 is merged, its stand-in on the reading pages swapped for Read mode.
**After Release 1 (the engineer's call, 2026-12-25):** he improves the look and feel of Read mode once version 1 is out.
**Design:** `specs/2026-12-25-read-mode-design.md`. **Plan:** `plans/2026-12-25-read-mode.md`. **Handoff:** `plans/2026-12-25-read-mode-handoff.md`.

### 5. The Bible lookup

Pure code, no provider: the bundled public-domain Bibles (World English Bible, King James Version), a parser for references ("Luke 15:3-7"), a check that a reference exists, the text of a passage, and a verse for a closing verse. The 66 books only: the extra books in Catholic Bibles are not included, and the lookup says so when asked for one (the engineer's call, 2026-12-25).

Creators are told that verses come only from these two Bibles, and that a passage pasted from another version is used as an idea and never shown as the verse (the engineer's call, 2026-12-25). The design's section 9 has the words. The lines in Settings and the terms came with item 3; item 8 adds the ones on Create, item 9 the one on Review.

**Owns:** `packages/story-engine/bible/`, and its own lines in `packages/story-engine/AGENTS.md`.
**Done when:** every reference in the source documents' test table resolves to its text, and a made-up reference is refused.
**Terminal:** a short stage, no browser walk. The engineer reads five passages from the lookup against a printed Bible; the licence texts of the bundled Bibles are in the repo; a verse loads in a real build of the creator app and on the Trigger.dev dev worker, and the size it adds is noted; the PR says the Catholic books question is answered.
**Before Release 1 (item 15):** the engineer settles whether King James Version verses may be sold in the United Kingdom in a book or a PDF.
**Seen in the terminal stage (2026-12-25):** a verse loads in a real build of the creator app and on the Trigger.dev dev worker. It adds about 8 MB to the server's files, one small file per Bible book, and no Bible text to what a browser downloads. The engineer read five passages against a printed Bible, three from the World English Bible and two from the King James Version, and they match.
**Design:** `specs/2026-12-25-bible-lookup-design.md`. **Plan:** `plans/2026-12-25-bible-lookup.md`. **Handoff:** `plans/2026-12-25-bible-lookup-handoff.md`.

### 6. The making job

The background job that makes a book, on mock stages: the orchestrator, one stage per step (story, characters, pictures, cover, voice), retries, live progress, cancel, a failed state with the credits back, and the making screen's data.

**Owns:** `apps/creator/src/trigger/`, `packages/story-engine/stages/`.
**Done when:** starting the job on mocks fills the sample book page by page with live progress, and a stage made to fail ends in the failed state.
**Terminal:** run the Trigger.dev dev worker on this computer; start a job on mocks against the dev database and watch the progress move; cancel one; make one stage fail and see the failed state and the rows; restart the worker in the middle of a job and see it carry on.
**Seen in the terminal stage (2026-12-25):** on the dev worker, database, and bucket, all of the list works. A job whose worker was stopped came back after about ten minutes and made nothing twice. The bucket held exactly the files the rows name. Trigger.dev took the five-minute sweeper on the free plan. A deployment built on Windows missed the sample's files; that is fixed.
**Before the first deployment (item 15):** look again that Trigger.dev accepts the sweeper in production. Its docs say a free plan refuses a schedule that runs more than once an hour.
**Design:** `specs/2026-12-25-making-job-design.md`. **Plan:** `plans/2026-12-25-making-job.md`. **Handoff:** `plans/2026-12-25-making-job-handoff.md`.

### 7. Downloads

From an approved book: one PDF of the whole book (the cover, every page, the end page) for A4 upright, the cover with the title drawn by the app or without it, and each page's picture, one download each. No ZIP (the engineer's call, 2026-12-25): many grown-ups would not know what to do with one. This item makes the files; item 9 builds the buttons.

**Owns:** `packages/story-engine/export/`, and its own lines in that package's manifest and `AGENTS.md`.
**Done when:** the sample book's PDF opens with the cover, every page, the end page, and embedded fonts, and the cover and each page's picture come out as a PNG each.
**Terminal:** no browser walk, since it has no screen. Open the PDF in a viewer and on a phone, and print one page and the cover at real size, the engineer judging them; the cover with the title at the top and at the bottom; make the PDF from pictures in the dev R2 bucket with the real keys; stream it from a real build of the creator app.
**Seen in the terminal stage (2026-12-26):** every file was opened and looked at on a computer, both kinds of story and the title at the top and at the bottom. The PDF was made from pictures in the dev bucket (about 4 seconds from this computer, most of it reading the pictures one after the other), and streamed from a real build of the creator app in 1 to 2 seconds. That build needs `serverExternalPackages: ["pdfkit", "@napi-rs/canvas"]` in the creator's `next.config`; item 9 adds it with its route. The shade behind the cover's title was made softer (the engineer, 2026-12-26).
**Not done on paper or on a real phone:** the engineer left the call to the agent (2026-12-26), who drew the pages at 360 wide and in black ink only, measured the 12 mm margins, and found nothing to change. Item 15 prints a PDF with real pictures; open it on a phone there too.
**Design:** `specs/2026-12-25-downloads-design.md`. **Plan:** `plans/2026-12-25-downloads.md`. **Handoff:** `plans/2026-12-25-downloads-handoff.md`.

## Wave 3: five items side by side

### 8. Create and the story plan

The Create screen from the mock: the kind of story, the idea box, "Write my story plan", the editable plan card, no matching passage, declined, the helpers (chips, Inspire me), age, length, picture style with Suggested, and "Create my story book" with its cost on the button. On mock providers.

A draft is saved once a plan is ready and after every change, and is found again in My books by its idea's first words, where it can be deleted (the engineer's calls, 2026-12-27).

"Who is it for?" shows each age with its line. The lengths are Short, Medium, and Long, each with its pages, a rough reading time, and its cost, and the one that suits the age is marked Suggested (the book contract design, section 6). A new version of a plan the grown-up changed asks "Replace your story plan?" first (the engineer's yes, 2026-12-27).

**Owns:** `apps/creator/` (create, and Delete on a draft's card in My books), and two small changes in `packages/story-engine/store/`: a function to change a draft, and the idea in the list behind My books (the design, section 4). **Needs:** 3.
**Terminal:** walk every state at desktop and 360 wide: empty, plan ready, no matching passage, declined, and a plan with its "written for" note after age or length changes; the chips and Inspire me fill the idea box, and ask before replacing; the cost and the kind of credit show on the button and change with the length; leave with a plan, find the draft in My books, keep writing, and delete one; both notices under the idea box; with the dev worker running, press "Create my story book" and land on the book's page; signed in on the dev project.
**Design:** `specs/2026-12-27-create-design.md`.

### 9. Review, Cover, and Characters

The making screen, the review screen with approve per page, new picture, rewrite words, the faithfulness list, the cover screen, the character screen, Approve all, and the Download part of the Share screen on item 7's functions (item 7's design, section 8). Editing an approved page unapproves it. On mock providers.

It also shows a stopped book as Stopped in My books, passes the closing verse to Read mode, and lets a book be deleted (the design, section 11). In the cloud it is built after item 8 and on top of it, since both change the My books card.

**Owns:** `apps/creator/` (books: making, review, cover, characters, share, the download route). **Needs:** 3, 6, 7.
**Terminal:** with the dev worker running, walk from "Create my story book" through the making screen to an approved book; approve, new picture, and rewrite words on one page; edit an approved page and see it need checking again; the title at the top and the bottom of the cover; every download on the Share screen; the character screen's warning and its cost; desktop and 360 wide. The design's section 14 has the full list.
**Design:** `specs/2026-12-27-review-design.md`.

### 10. Real words

The Anthropic adapters for the story plan, the story, rewrite, the faithfulness check, and the safety check on typed text, with the prompts, Zod parsing with one repair round, declines, and the lookup from item 5 feeding the passage text and proving every reference. Tested on recorded answers; the full real run is item 15.

The grown-up names her church in Settings and her stories follow it; the default is what all churches share (the engineer's call, 2026-12-27). Version 1 is Christian only. A general story with no religion, a label for a book's church, and a reader's switch wait for publishing, after Release 1.

**Owns:** `packages/story-engine/providers/anthropic*`, `packages/story-engine/prompts/`, and the small changes the church needs: one optional input on five provider methods in `packages/story-engine/contract/`, the words stage in `packages/story-engine/stages/`, the setting in `packages/shared/lib/db/account-settings.ts`, the key in `packages/shared/lib/env/`, and in `apps/creator` the Settings line and the Create actions (the design, section 5). **Needs:** 5, 6, 8, 9. In the cloud it is built after item 9 and on top of it.
**Terminal:** on the engineer's yes and under a small spending limit, run the try-out script once on the real model for each row of the design's table (section 14); the engineer reads a Bible story and a character-building story for faithfulness and for the age band; the cost of each call is printed. In a browser, with the plan and the safety check real: a plan, a decline, no matching passage, the helpers, and the church in Settings. A whole book with real words waits for items 11 and 12. With no yes, say so in the PR and leave it to item 15.
**Design:** `specs/2026-12-27-real-words-design.md`.

### 11. Real pictures

The fal adapter for character references, page pictures, and the cover, on two models picked by a setting; the picture safety check; the cost of each picture; and the eight styles. Page pictures and cover art are 4 by 3 at 2K, at least 2048 by 1536 pixels or the nearest the model offers, so they print well (item 7's design, section 8). The cloud session checks fal's model pages before writing a call. Tested on recorded answers.

Each character is drawn once, and every page is drawn from those pictures with each one's name and look. How Jesus is shown is a setting with three choices, and Create says which one is set. No religious object is drawn unless the scene names it, and the family's church is never sent to the picture service (the engineer's calls, 2026-12-30). The live site stays on the mocks after this item: a real book also needs items 12 and 13.

**Owns:** `packages/story-engine/providers/fal-image/`, `packages/story-engine/styles/`, the picture check in `packages/story-engine/providers/anthropic/`, and the small changes the design's section 5 lists: optional fields in `packages/story-engine/contract/`, the stages that pass them, the story writer's rules for scenes in `packages/story-engine/prompts/`, the three choices in `packages/shared/lib/db/`, the key in `packages/shared/lib/env/`, and in `apps/creator` the Settings choices, one line on Create, and the style samples. **Needs:** 6, 8, 9, 10.
**Terminal:** check the models, their inputs, and the prices against fal's pages again; on the engineer's yes and under a small limit, run the try-out: two characters, three pages, and a cover in two styles, Jesus in two of the three ways, and the eight style samples; the engineer looks for the same character on every page and for a clean cover with room for the title; the size and the time of a real picture written down; Settings, Create, and the style tiles in a browser at desktop and 360 wide; sign in tried on the branch's Vercel preview. With no yes to real calls, leave them to item 15. The design's section 13 has the full list.
**Design:** `specs/2026-12-30-real-pictures-design.md`. **Plan:** `plans/2026-12-30-real-pictures.md`. **Handoff:** `plans/2026-12-30-real-pictures-handoff.md`.

### 12. The read-aloud voice

The voice adapter with word timings, narration stored per voice, made again when a page's words change, and the three voices in Settings. Tested on recorded answers.

**Owns:** `packages/story-engine/providers/fal-voice*`. **Needs:** 6.
**Terminal:** on the engineer's yes and under a small limit, make one page in each of the three voices; the engineer listens and picks; play it in Read mode and check the lit word against the voice; change a page's words and see only that page made again. With no yes, leave it to item 15.

## Wave 4: two items side by side

### 13. Picture credits and payment

The ledger in use (debit at the start of a job, refund on failure), the free first book under a monthly cap, PayMongo checkout and its webhook in test mode, the Credits page, and the cost on every paid button. Video credits exist in the ledger and are sold from item 16. Every number comes from the prices table. It also caps the free requests on Create (a story plan, another version, Inspire me, an idea from the chips): each costs real money and no credits, so the cap is in place before a real provider reaches a deployment (item 8's design, section 12).

**Owns:** `packages/shared/lib/ledger/`, `packages/shared/lib/payments/`, `apps/creator/` (credits, checkout, webhook). **Needs:** 3, 8, 9.
**Terminal:** the migration on dev if there is one; with the PayMongo test keys, pay for a pack from start to finish and see the webhook arrive (through a preview address or a tunnel) and the credits land once; press pay twice and see one grant; make a book and see the debit, then fail a job and see the refund; the free first book, then a second one refused; the ledger rows add up to the balance shown.

### 14. swistories.com, first version

The reader app: the Our books shelf, linking a child's device with a code from the creator, the private link and its off switch, the grown-up gate, its own sign in page, and Read. No ads, no tracking, no payment yet.

**Owns:** `apps/reader/`. **Needs:** 3, 4, and the engineer's written confirmation.
**Terminal:** the engineer's written confirmation is in the repo before any other step; link a second browser with a code from the creator and see Our books; open a private link signed out, switch it off, and see it closed; the grown-up gate in front of sign in and the creator link; the browser's network panel shows no tracker and no outside font or script on a reading page; read a book on a real Android phone.

## Wave 5: Release 1 (a terminal session, with the engineer)

### 15. The real round and Release 1

There is no cloud stage. Before the release, the engineer reviews the terms of every provider for a product whose finished books are read by children. Run every real provider once, in the engineer's hands and under a spending limit: a real story plan and story, real pictures in three styles on a ten page book, a real voice, a PDF printed, a PayMongo test payment. Fix what the round finds. Then the two Vercel deployments, the two addresses, and the release checks. Real payments stay off until the prices are set.

## After Release 1

Each item below has the same two stages.

### 16. Story video and Watch (wave 6)

The first version joins the book's own pictures with slow movement and the read-aloud voice, with the words on screen as a switch. Video credits go on sale. Watch appears beside Read on swistories.com. Generated video comes after, as a dearer choice.

**Terminal:** render the sample book's video with ffmpeg on this computer and on the dev worker; the engineer watches it wide, tall, and square, with the words on and off, and listens for the voice in step; the thumbnail; Watch on a real phone.

### 17. swiStories' own library (wave 6)

The public shelves on swistories.com, a free shelf that needs no sign in, and the tools for the engineer to put swiStories' own books there. Runs beside item 16: it owns `apps/reader/`, item 16 owns the video stages and the creator's share screens.

**Terminal:** put two books on the free shelf with the engineer's tools; open the shelves signed out, on a phone; a book taken off a shelf is gone at once.

### 18. Creators publish free books (wave 7)

Publish from the creator, the review queue, reports, takedown, a page per creator, and swiStories picks.

**Terminal:** with two accounts on dev, publish a book from one, review and approve it as swiStories, see it on swistories.com signed out; refuse one with a reason; report a book and take it down; edit a published book and see it leave the shelf until reviewed again.

### 19. Membership and creator earnings (wave 8)

The family membership on swistories.com, Free or Members on a book, the free sample of a Members book, and what creators earn.

**Terminal:** with the PayMongo test keys, buy a membership behind the grown-up gate and see Members books open; let it end and see them lock on the shelf, never inside a story; the free sample of a Members book; a creator's earnings figure against the reads in the dev database.

## Later

Tagalog and Cebuano, generated video, the books in Catholic Bibles if they are not in Release 1, a printed book by post, mobile apps.
