# Handoff: Create and the story plan (roadmap item 8)

From the cloud session (stage 1) to the terminal session (stage 2). Branch `feat/create`, started from `docs/create-design` with `origin/dev` merged in (it was already up to date). No PR was opened and nothing was merged.

Design: `docs/superpowers/specs/2026-12-27-create-design.md`. Plan: `docs/superpowers/plans/2026-12-27-create.md`. The plan was carried out with `subagent-driven-development`: a fresh subagent for each task, test first, a review after each, and a review of the whole branch at the end. The engineer was away, so the plan was not shown for approval first.

> **The terminal stage (2026-12-27)** is recorded at the end of this file. It changed the age and length choices, and settled the question under "For the engineer to decide".

## What was built

Everything in the design:

- `/create`: the kind, the idea, the story plan and all its states, age, length, style, a draft that saves itself, and "Create my story book" with its cost and credit kind.
- The helpers: the chips, "Inspire me", and "Replace your idea?".
- A draft opened again from My books ("Keep writing") and deleted there.
- The two named changes in `packages/story-engine/store/`: `setChoices`, and the idea on a card.
- `apps/creator/AGENTS.md` and `packages/story-engine/AGENTS.md` have this item's lines.

**Left out:** nothing in the design. The `CHANGELOG.md` line and the roadmap row are not touched: stage 2 writes them.

**Migration:** none. **New environment value:** none. **New package:** none.

## Checks

Run one at a time on this branch, Node 24, with no environment values:

- `npm run lint`: passes.
- `npm run typecheck`: passes.
- `npm run test`: 156 files, 2,925 tests, all pass.
- `npm run build`: passes.
- `npm run db:check`: not run, no schema change.

The app was also run in this machine's Chromium, a production build at 1280 and 360 wide, against stand-ins that are not committed: a local Postgres with the repo's migration and placeholder prices, a fake sign-in server, and the mock providers. Seen working there:

- An idea to a plan; the first save putting the draft in the address; typing on through later saves with one book and no lost words; a reload bringing the draft back, and an idea not planned yet, on a new story and on a draft.
- A second plan asked for while the first save was still on its way; a new age bringing the "written for" note; a change of kind dropping the plan.
- The chips and "Inspire me" filling the box, and the question before replacing.
- A start refused with "Making books is not switched on here yet."; the draft stays.
- My books: the draft's card, its Delete, and focus after it. A wrong draft address goes to a new story.
- A link pressed while a plan request was held for 8 seconds leaves at once.
- Nothing wider than 360 on the phone width.

## What this session could not see

The design's own terminal list (section 14) stands in full. On top of it:

- [ ] **A start that works.** It needs the dev worker. The start must land on the book's page; only tests have seen that.
- [ ] **Real sign in** on the dev project. The stand-in accepts anyone.
- [ ] **Declined, no matching passage, and a passage that is too long.** The mock plan writer always answers with the sample's passage, so the badge does not follow the idea and these states were seen only on a temporary page with made-up answers.
- [ ] Type in the plan, press Back within a second, then "Keep writing": the last words should be there.
- [ ] A link pressed at the very moment the first save lands may be dropped by the address change. Press again and see how often it happens.
- [ ] With slow answers: Next sends one server action at a time, so a save can wait behind "Inspire me" or "Write the idea for me" (up to 45 seconds). "Saving..." stays up meanwhile, and closing the tab warns.
- [ ] On a real phone: put the app in the background while typing, and come back. Close the helpers while one works: the panel opens again when a question arrives, and may push the plan down.
- [ ] On a phone, reload while a plan is being written on an existing draft: the new idea comes back.
- [ ] The same draft open in two tabs.
- [ ] A screen reader once through the screen.

## For the engineer to decide

**A new version replaces an edited plan with no question.** "Try another version", "Write it again", and "Write my story plan" save the new plan over the old at once, also when the grown-up rewrote it by hand. The idea box asks "Replace your idea?"; the design says nothing of the plan, so it was left. A cheap answer: ask only when the words differ from what the plan writer gave.

## Calls made without the engineer

From the plan:

1. A new story opens on Bible story, ages 6 to 8, and 6 pages, as in the mock. Choosing an age does not change the length.
2. When asking for another version fails, the last plan comes back under the error message, so no words are lost. After Declined and no passage it does not, as section 6 says.
3. An idea typed before any plan exists is kept in this tab (`sessionStorage`), so a reload does not lose it. It goes when the page is left or the first save lands. The browser also warns before closing a tab with unsaved words.
4. A save also goes at once when the app is put in the background.
5. When the idea box is emptied, saves use the idea the plan was asked from.
6. A reopened draft's style counts as chosen, so a new plan does not change it.
7. "Keep this plan" holds for the age and length chosen then; another change shows the note again.
8. A plan writer that throws `provider_refused` is Declined, not Error. A plan for the wrong kind, or longer than 1,500 characters, is an Error.
9. The start reads the draft again after the safety check, and stops if its plan or passage is not what was checked: "This draft was changed somewhere else. Open it again from My books."
10. The server too refuses a start when the price row is missing. A price row that is not active counts as missing.
11. "Replace your idea?" shows the new idea with "Replace it" and "Keep mine".
12. The limits: 20 seconds for a safety check, 90 for a plan, 45 for an idea; the page allows 180.
13. The stand-in tile is a plain block; the picture's address comes from `stylePicture(id)` in `src/lib/style-pictures.ts`.

While building:

14. A blank idea box saves the idea the plan was asked from, not the last letters left while deleting (this is how call 5 is done).
15. While a book starts, everything but the start button is off, so nothing typed is lost to the move to the book.
16. "Try another version", "Write it again", and "Try again" use the idea in the box, or the plan's idea when the box is empty.
17. What a refused start said goes away with the next change to the book. A declined plan's reason sits by the plan and takes focus.
18. "Make it a character-building story instead" shows for a passage that is too long too. When the nearest passages are all too long the answer is "too long", else "not found".
19. A missing price is said before "Write a story plan first".
20. When the first save fails during a start, only the saved line says so.
21. A start stops with "This draft was changed somewhere else" when anything that shapes the book changed, not only the plan or passage.
22. A second plan request keeps the draft's earlier plan saved until the new one is ready; one that changes the kind drops it from the screen.
23. After a failed save, any change tries again, and undoing the change does too. The message stays until a try works.
24. The first Delete button is named with the draft's words for a screen reader. Both buttons are off while it deletes, with no extra line.
25. One helper works at a time. A change of kind drops its answer; a change of age keeps it.
26. A late answer never takes focus from where the grown-up is working. It moves to the idea box only from the pressed button.
27. The helpers' ideas are not safety checked by themselves, as designed: the idea is checked when its plan is asked for, and the plan at the start.
28. Status words for a screen reader that the design does not give: "Writing your idea...", "Finding three ideas...", "Your ideas are ready", "Your idea is ready".
29. Server actions with slow answers are called through `components/use-ask.ts`, never awaited inside a React transition: that held every link on the page until the answer.
30. An idea typed on a draft whose plan is not showing (a changed kind, Declined, no passage, a plan being written) is kept in the tab too, for that draft only, with its kind. After a reload the idea stands beside the last saved plan, or, if the kind had changed, with no plan. Beside the old plan it then saves by itself, as any idea typed beside a plan does. That includes an idea that was declined: the design (section 6) saves nothing at that moment, but such an idea can so end up as the draft's name in My books. The book is made from the plan, which is checked at the start.

## Known and left

- **Two races of milliseconds.** A save from another tab between the start's second read and the book's lock would start a plan the safety check did not see; a start between the read and the delete would delete a book being made. Closing them needs `startBook` and `deleteBook` in the store and stages to compare under the lock, which this item may not change.
- **A first save whose answer is lost** makes a second draft when it tries again. It needs a key in `createBook`. The grown-up can delete the spare one.
- **A save that never gets an answer** leaves "Saving..." up and holds the start until a reload.
- After "This draft was changed somewhere else", unsent words in this tab are still saved over the other tab's: the last save wins, as designed.
- After "already started" or "gone" on Delete, the old card stays until a reload.
- The focus ring classes and the red Delete button are copied in several files. They belong in `packages/ui`, which is not this item's.
- `settings-form.tsx`, `delete-account.tsx`, `sign-in-form.tsx`, and `account-menu.tsx` await an action inside a transition too, so links likely wait there as well, for a short time. `use-ask.ts` would fix them.
- An open "Replace your idea?" is in the page twice for a screen reader, and "Your idea is ready" stays in its hidden region until the next helper is used.
- Press a link in the moment between "Create my story book" and its last save, and the start still goes; it may then bring the grown-up to the book.
- A changed kind with an empty idea box is not kept over a reload. A reload in the instant between the first save and the address change opens an empty new story; the draft is in My books.
- A kept idea can come back in a tab that left the page by typing another address.

## The terminal stage (2026-12-27)

**Changed**

- **Age and length** now follow the book contract design (section 6, "For the items that build the Create screen"), which this item's design had left out: "Who is it for?" with every age's line; Short, Medium, and Long with the pages, a rough reading time, and the cost; "Suggested" on the length that suits the age; and on Long, "There is more to check before a child can read it."
- **"Replace your story plan?"** comes before a new version takes the place of a plan the grown-up changed (the engineer's yes). "Try another version", "Write it again", and "Write my story plan" all ask.

**Calls made without the engineer**

1. The reading time is the middle of the age's target words, times the pages, at 100 words a minute, and at least 1 minute.
2. A new story still opens on Short, though Medium is the one suggested for ages 6 to 8. Choosing an age still does not change the length.
3. A reopened draft always asks before its plan is replaced: no column keeps the words as they were first written, so nobody can tell whether they were changed.
4. "Try again" after a failed new version does not ask a second time. An emptied plan does not ask. A change of kind still removes the plan with no question, as designed.

**Seen in Chrome, signed in on the dev project, on the mocks**

- At desktop width: an idea to a plan, the NIV notice, the "written for" note, the question answered both ways, no matching passage, declined, the chips and "Inspire me" with "Replace your idea?".
- Words typed right before a link was pressed were there after "Keep writing".
- With the dev worker: "Create my story book" landed on the book's page, about 7 seconds after the press on a dev build.
- At 360 wide, in a frame: the same states, with nothing wider than the page and no control under 44 high. A draft deleted from My books, with the focus on the heading after it.

**Not seen**

- The cost changing with the length: the placeholder prices are the same for all three. Tests hold it.
- "That passage is too long" and a start with the worker's key missing: only tests here; the cloud session saw the second.
- A second browser, two tabs, a real phone, and a screen reader.
