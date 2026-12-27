# Handoff: Review, Cover, and Characters (roadmap item 9)

From the cloud session (stage 1) to the terminal session (stage 2). Branch `feat/review`, started from `docs/review-design` with `origin/dev` merged in. No PR was opened and nothing was merged.

> **The terminal stage (2026-12-27)** is recorded at the end of this file. It settled the three questions under "For the engineer to decide".

Design: `docs/superpowers/specs/2026-12-27-review-design.md`. Plan: `docs/superpowers/plans/2026-12-27-review.md`. The plan was carried out with `subagent-driven-development`: a fresh subagent for each of the 11 tasks, test first, a review after each, a review of the whole branch at the end, one round of fixes, and one review of those fixes. One small fix came after that last review and had only its own test and the full checks (`fix(review): a refused rewrite brings no old failure back`). The engineer was away, so the plan was not shown for approval first.

## What was built

Everything in the design:

- `/books/<id>`: the making screen, with its steps, tiles, "Check the pages that are ready", Cancel, "Try again", "Carry on", and Delete; it turns into the review screen by itself.
- The review screen: the picture, words, tap label, "New picture", "Rewrite words", and approval of each page; the notes about the Bible passage and "Read the passage"; the last page; "Approve all and open book".
- `/books/<id>/cover`, `/characters`, `/share`, and the download route.
- The jobs earlier items left: a stopped book on My books, the closing verse in Read mode, and the way back from it.
- `apps/creator/AGENTS.md` has this item's lines.

**Left out:** nothing in the design. The `CHANGELOG.md` line, the roadmap row, and the root `AGENTS.md` are not touched: stage 2 writes them. Product code changed only in `apps/creator`.

**Migration:** none. **New environment value:** none. **New package:** none. `apps/creator/next.config.ts` lists `pdfkit` and `@napi-rs/canvas` in `serverExternalPackages`, as item 5 asked.

## Checks

On the last commit with code, Node 24, with no environment values:

- `npm run lint`: passes.
- `npm run typecheck`: passes.
- Tests: 195 files, 3,635 tests, all pass. Run as three shards of `npx vitest run`, side by side.
- `npm run build`: passes.
- `npm run db:check`: not run, no schema change.

## Seen in a browser here

A production build in this machine's Chromium at 1280 and 360 wide, against stand-ins that are not committed: a local Postgres, a fake sign-in server, a fake file store, and a fake Trigger.dev that runs the real stages on the mock providers. Nothing was wider than 360.

Seen before the last round of fixes:

- An idea to a plan, a start, the making screen, and the turn to review by itself; checking pages while the rest is made.
- Refused words, words kept over a reload, saving, a new picture, a rewrite, the tap label; approving one page and all.
- A page changed in another tab: "This page changed. Please look again.", and nothing approved.
- The cover's title, place, reference, new picture, and approval.
- Every download on the share screen.
- A changed look redrawing the book; stopping that, and "Carry on" offered.
- Stop before the pictures and after; "Try again", "Carry on", a failed book, Delete, missing pictures, and missing voices.

Seen after it: a page and the cover cannot be approved while their picture does not load; the button waits for a slow new picture; the link to the notes at 360; a new name on the characters screen.

## What this session could not see

The design's own terminal list (section 14) stands in full. On top of it:

- [ ] The dev worker, real sign in, real R2, and a deployed build. The download route needs `pdfkit` and `canvas` on Vercel.
- [ ] A whole-book PDF over 4.5 MB from a deployed build. The files here were small.
- [ ] A character-building book on every screen: no passage, no notes, no reference switch.
- [ ] The closing verse in Read mode with a real book. The sample book has none, so `/sample` shows none.
- [ ] Cancel pressed just as the pictures start: the question must change its words before a second press.
- [ ] Safari and a real phone: the downloads, going offline and back, and Back after the notes link.
- [ ] Back to a book from another page: it may show an older state for about two seconds.
- [ ] A screen reader once through review.

## For the engineer to decide

1. **The Bible versions line on a character-building story.** "Please use your own words here. Most Bible versions need their publisher's permission." shows beside changed words on both kinds, since the design gives no condition. It may belong on Bible stories only.
2. **An unsaved cover title is lost on a reload.** The browser warns first. The design keeps words, labels, and questions only.
3. **"Approve all" can approve pages that were never opened.** The design allows it, and the question says so.

## Known gaps

Need a change in `packages/story-engine`, which this item does not own. Item 13 should look at the first three before credits are real:

- **Cancel.** The server checks that the credits still come back, then cancels. If the pictures start between the two, the book stops and the credits stay spent. `cancelMaking` would have to check the promise in its own transaction.
- **Price.** The price is checked, then the work starts. A price changed in between is not caught.
- **Delete.** The check for open work comes before `deleteBook`. A job started in between from another tab loses its book.
- Leaving the page during a whole-book PDF does not stop the work on the server.

In `apps/creator`:

- A tab left open on old words can save over newer words from another tab, a paid rewrite too. The page needs checking again after, so nothing unsafe follows.
- "Your picture credit came back." is left out for a failed picture while "Not every picture was drawn again" stands, because the read does not say which job failed.
- After words are saved by hand, the line about a failed rewrite comes back if the grown-up goes to another page and returns, until the page is approved or rewritten.
- A picture that loaded once stays approvable if its address fails later.
- The characters, making, and side pictures set their address again at each redraw. It may show as a flicker. `page-picture.tsx` has the pattern to copy (a stable `onError`).
- A book row marked approved while a page is not gives 500 from the download route, not 403. No file is sent either way.
- A failed or draft book on the cover screen would say "Something is still being made". No link leads there.
- If another tab approves the book while the "Approve all" question is open, focus is lost.
- "New cover picture" stays on while a title is being saved.
- Several questions are safety-checked at once: if one check breaks, the plain refusal of another is not shown.
- A read that waits behind a slow action can count as a failed one; the line shows only after three.
- A page already drawn by an open "Draw the missing pictures" job says "Being made" until the job ends, and has no test of its own.
- `drawCover` refreshes My books also when nothing changed.
- `testing/books.ts` has a hand copy of the job's progress shape, which `story-engine` does not export. The route test "has time to fetch every picture" only checks a constant.

## Calls made without the engineer

From the plan:

1. Making and review are one client component on one page: when the making ends the screen changes by itself, with no load of a page.
2. "Check the pages that are ready" shows once the story step is over, which for a Bible story includes the check, so the notes are there.
3. While the book is being made the Cover entry of the list says its state and is no link, since `/cover` opens only for a book that is ready to check (section 5).
4. While a whole book or a characters job is open, a page can be approved when `getMaking` says its picture is ready. At any other time an open job for that page holds the button, a voice too.
5. The server too refuses an edit by hand while a job holds that part, in the same transaction as the save.
6. A paid or free press sends the price it showed. When it differs from the price now, nothing starts: "The price of this has changed. Please look at the button again."
7. A missing or switched off price row holds the button, with "Prices are not set up yet", as on Create.
8. "Rewrite words" and "Approve this page" are off while the page has words or a label that are not saved. "Put back" beside "Save words" drops what was typed.
9. Words, tap labels, and questions typed and not saved are kept in this tab for the book (`sessionStorage`), and the browser warns before the tab closes.
10. Review opens on the first page still to check, else page 1. After an approval "Next page to check" leads to the next one; the screen does not jump by itself.
11. The closing line of the notes shows on every page once the check has run, also under "Nothing added that we could find."
12. A page whose picture is neither ready nor being made says "Could not be made", also when a stop left it waiting.
13. The voices line shows when a page has no narration that fits its words, in any voice; Read mode plays any that fits.
14. The titled cover is drawn by the hook that every screen of the book uses, only for a book that is ready to check or approved and whose cover has no open job, once for each art, title, and place. A failure shows "The title could not be put on the cover." with "Try again".
15. A change of the cover's place while there is no ready art saves the choice; the title is drawn when the art comes.
16. After three reads in a row that fail, a line says "We cannot reach swiStories right now. Trying again." Reading goes on.
17. A picture's address is kept for 50 minutes, then the newest is used. The address works for 60. A picture that fails to load asks once for a new one.
18. A download is fetched by the page and then saved, so the button knows when it is over. One at a time.
19. The plain cover page of the first slice is not built apart: the whole cover screen comes right after review.
20. A grown-up cannot preview an unfinished book in Read mode. The item 3 design left this to item 9.
21. The characters' making screen is headed "Drawing your pictures again".

While building:

22. **An approval waits for its picture.** "Approve this page" and "Approve cover" are off until the picture has loaded on this screen: "You can approve this page once its picture shows." A picture that cannot be loaded says so. The whole-branch review found this: before, a broken picture could be approved.
23. Cancel sends what its question promised about the credits. When that has changed, nothing stops and the question is asked again.
24. On a narrow screen, a page with notes has a link above its approval: "See what was added to the Bible passage, below."
25. An approved book shows "Read the book" in place of "Approve all and open book".
26. "Delete this book" is on the making screen for a stopped or failed book only, and always on Share.
27. A character change sends only what changed; the server fills in the rest from the book.
28. Reading goes on after a failed read. A read with no answer for 30 seconds counts as failed. The title is tried three times before "Try again".
29. The cover's controls are off, with a line that says why, while the book, the characters, or the cover is being made.
30. On Share, "Read the book" is off until the book is approved.
31. Words the design does not give, among them: "Put back", "Saved", "Stop making it", "Write the words of this page", "Write what the child taps", "Write a question, or remove it", "Write a title for the book", "Putting the title on...", "Some pictures could not be made.", "Something is still being made for this book. Try again in a moment.", "This book is already gone.", "This picture could not be loaded. Check your connection and load the page again.", "The download could not be made. Try again."
32. Commits carry the co-author line of the session that wrote them.

## Older notes for item 9

Followed: approvals pass what was seen; the title and reference are checked before drawing; the owner is checked before a download; the route streams, names the file, and stores no copy; one address is kept for each picture; edits wait for an open job; review reads its pictures from the book; a stopped book says "Stopped" and "Carry on".

Not followed, because this item's design says otherwise:

- `UI-SPEC.md` and the mock: the ZIP, the video card, the private link, and the book list on Share; "Add a character", "Remove", and "Try a new look" on Characters; the title drawn by the browser over the cover.
- The design's own first slice has a plain cover page. The full cover screen was built at once (call 19).

Left as it is: the card's "0 of 10 to check" on My books.

## The terminal stage (2026-12-27)

**Decided** (the agent's recommendations; the engineer answered "continue")

1. The line about Bible versions shows on Bible stories only. Changed, with a test.
2. An unsaved cover title is still lost on a reload, after the browser's warning. Left.
3. "Approve all" can still approve pages that were not opened, and its question says to look at each one. Left.

**Seen in Chrome, signed in on the dev project, on the mocks, with a production build on this computer and the dev worker**

- Making: a book started from Create, left and found again in My books, a page approved while the rest was being made, and the turn to review by itself.
- Stopping: before the pictures ("Try again", credits back) and after they started ("Carry on", free). With the question open, its words changed by themselves when the pictures started. "Stopped" and "Carry on" in My books.
- Failing (`PROVIDER_PICTURE=mock:fail`): the reason, the credits back, and "Try again", which then made the book.
- One page: words by hand, the tap label, a new picture, a rewrite, and the approval. A new tap label on an approved page took its approval away.
- "Read the passage", with its words from the lookup. The questions on the last page.
- The cover: the title at the top and the bottom, the reference on and off, a new title, and the approval.
- Characters: the warning, the cost, the button off until something differs, and a changed look redrawing the book, after which every page needs checking again.
- "Approve all" to Read mode. Every kind of download answered 403 before the approval; after it, the PDF, both covers, and a page's picture came with the right type, name, and `no-store`. They were read in the page, not saved or opened in another program.
- A character-building book on review: no passage and no notes.
- At 360 wide, in a frame: making, review, cover, characters, share, and My books, with nothing wider than the page. On the first four of a book that is made, no control under 43 high.
- No error in the browser's console on the screens where it was read, and none in the server's output.

**Slow on this computer:** a press took 4 to 16 seconds. One trip to the dev database in Singapore took 55 to 300 ms from here, and a press makes many, one after another. The app's server should run in the same region as the database; time a press again on the first deployed build.

**Not seen**

- "Delete this book" was opened and its question read, but not confirmed. Tests hold the rest.
- The closing verse, on the last page and in Read mode: no mock story has one. Look at it with item 10's real stories.
- Notes with something in them: the mock check found nothing added on the page that was looked at.
- "New cover picture", "Draw the missing pictures", "Make the voices", and saving a question were not pressed.
- A deployed build, and a PDF over 4.5 MB.
- Safari, a real phone, going offline and back, two tabs, and a screen reader.
