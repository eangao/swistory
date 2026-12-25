# Handoff: Read mode (roadmap item 4)

From the cloud session (stage 1) to the terminal session (stage 2). Branch `feat/read-mode`, started from `docs/read-mode-design` with `origin/dev` merged in (it was already up to date). No PR was opened and nothing was merged.

Design: `docs/superpowers/specs/2026-12-25-read-mode-design.md`. Plan: `docs/superpowers/plans/2026-12-25-read-mode.md`. The plan was carried out with `subagent-driven-development`: a fresh subagent for each task, a review after each, and a review of the whole branch at the end.

## What was built

Everything in the design's sections 5 to 11, in `packages/ui/read-mode/`:

- `toReadBook` (server) and `ReadMode` (browser), the only two things an app imports, from `@swistory/ui/read-mode`.
- The cover, a page, and the end, in both layouts; Read to me with the lit word; the tap; the page turn, the slide, the fade; reduced motion; swipes, arrow keys, and focus.
- One dependency line in `packages/ui/package.json` (`@swistory/story-engine`), its line in the lock file, and this item's lines in `packages/ui/AGENTS.md`.

**Left out:** nothing in the design. The `CHANGELOG.md` line and the roadmap row are not touched: stage 2 writes them.

**Migration:** none. **New environment value:** none. **New token:** none.

## Checks

Run on this branch, Node 24:

- `npm run lint`: passes.
- `npm run typecheck`: passes.
- The whole test suite (`npx vitest run`, what `npm run test` runs): 39 files, 667 tests, all pass.
- `npm run build`: passes.
- `npm run db:check`: not run, no schema change.

One test of the cover's fade failed once when several checks ran at the same time, because it used the real clock. The tests with motion now hold the clock still; four copies at once pass.

A throwaway page (not committed, in a worktree) was also looked at in this machine's Chromium, on the sample files:

- Cover, page, end, `longestPage`, a 120-letter title, five long questions, and pictures that fail, at 1024 by 768, 360 by 640, 768 by 1024, 740 by 360, and 1600 by 900. No button was out of reach, covered, or too small. `longestPage` does not scroll at 1024 by 768.
- The fold both ways, the slide, the fades, the stars.
- The real `page-1.mp3`: the lit word followed the sound's clock, went at the end, Next was called for, and page 2's voice played on the same sound element after Next.
- Touch made by the browser's own test tools: a swipe on the picture and on the words turns, up and down does not.
- Two quick presses on Next on the last page stay at the end, at three sizes, with and without reduced motion. A play started from outside the page is stopped again (a script stood in for the headset button).

## What this session could not see

For the terminal session, on top of the design's own terminal list (section 11):

- [ ] **Listen.** Nobody has heard it. Does the lit word fit the voice; is the chime pleasant, and quieter than the voice.
- [ ] **Look at it moving.** Only still pictures were seen. The timing of the fold (1s), the slide (0.6s), the fade (0.4s), the stars (0.8s), and the pulse; the drift for a minute.
- [ ] **A real Android phone:** the swipe, the tap, and the voice carrying on to page 2 with no new press.
- [ ] **The phone's lock screen and a headset button**, on Android: lock while it reads, press play from the lock screen, and come back. The voice must stay quiet until Read to me, and must never be the page before.
- [ ] **An iPhone or iPad:** the same; and after a sound fails and Read to me is pressed again, whether it carries on from its place. The address must be able to serve part of a file.
- [ ] **The phone's address bar.** A window resize ends a turn at once. If the bar sliding away cuts turns short, make the listener watch the width only (`read-mode.tsx`).
- [ ] **Safari and a keyboard:** page words or a long cover title that overflow may not be reachable with the keys. The end's words are.
- [ ] A screen reader once through the book.

## For the apps (items 3 and 14)

- Call `toReadBook(bookView, { voiceId })` on the server and pass only its result. Never pass a `BookView` to the browser.
- **Sign a real book's files for 12 hours** when building the `BookView` for Read mode. Read mode cannot ask for new addresses. The sample's never expire, so no test shows it.
- The app needs `@swistory/story-engine` among its dependencies and in `transpilePackages` in `next.config.ts` once it imports the sample or `toBookView`. The throwaway page needed both. This branch does not touch `apps/creator`.
- `ReadMode` covers the whole window by itself. Give it a route with no header.
- To show another book in the same place, give `ReadMode` a `key`: it keeps its page when only `book` changes.

## Calls made without the engineer

From the plan:

1. While a turn plays, the count, the dots, and the buttons already show the page being arrived at.
2. On the cover, the arrow keys and a swipe do nothing. Read again goes to the cover with the same soft fade.
3. A swipe is a touch or a pen, at least 50px, and at least 1.5 times as far sideways as up or down. A mouse drag is not a swipe.
4. A held arrow key turns once, and so does a held Enter on a button. Arrow keys with Alt, Ctrl, Meta, or Shift, or typed in a field, do nothing.
5. A voice that makes no sound for 10 seconds counts as one that will not load.
6. When the device stops the voice (a call, a headset), it is the same as Pause.
7. A paused word stays lit.
8. A mark that stands alone is left out on both sides when the counts differ, and is never lit then.
9. The next page's voice is fetched ahead by a second sound element that is never played.
10. The drift is a zoom of 7% toward one side, 20 seconds each way, a different side on each page.
11. The cover picture's alternative text is "The cover of" and the title.
12. The dots are hidden on a phone on its side.
13. The focus stays on the button pressed; when that button goes away, it moves to the new page.
14. The fold is drawn with copies of the two sheets, removed after the turn.

While building:

15. **The end's buttons are in the order Back, More books, Read again.** A quick second press on Next on the last page used to land on More books and leave the book. Read again also ignores a press in its first 600ms.
16. When the device starts the voice by itself (a lock screen's play button), Read mode pauses it again.
17. The sheet stops growing at 1200 by 675 when beside; when stacked only its width stops.
18. A long tap label is cut at two lines when beside. A screen reader still has all of it.
19. A press on a cover button during the 0.4 second fade back to the cover is ignored.

## Known and left

- On a small phone, a quick double tap on "I will read it myself" can land on Read to me on page 1 and start the voice. Pause stops it.
- If reduced motion is switched on during a bounce, that bounce runs to its end (under a second).
- When Read mode leaves the screen, only the newest voice being fetched ahead is stopped.
- `useEffectEvent` needs React 19.2. The repo has it; the `react` peer line in `packages/ui/package.json` still says `^19`.
