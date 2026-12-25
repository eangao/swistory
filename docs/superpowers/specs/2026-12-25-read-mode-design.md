# Read mode

Roadmap item 4. Written 2026-12-25 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent. Everything else was decided by the engineer in the brainstorm of 2026-12-25, or comes from the direction design (`2026-12-24-new-direction-design.md`), the roadmap, or item 2's design (`2026-12-24-book-contract-design.md`).

## 1. Why

This is the screen the whole product exists for: a child reads a story, or is read to. It should feel like a paper story book, not a slideshow, and a three year old should manage it with one finger. Two apps use it: the creator's Read page (item 3) and swistories.com (item 14).

The engineer clicked through a working mockup of the whole flow and liked it. He will improve the look after Release 1, so this item builds what the mockup showed and does not polish past it.

## 2. Goals, non-goals, anti-goals

**Goals**

- The sample book reads from cover to end on a tablet and on a phone.
- Read to me needs one press for the whole book, and the lit word stays in step with the voice.
- Every rule of the reading (which page, reading or paused, what happens when a voice ends) is proven by tests that need no browser and no sound, because the cloud session has neither.

**Non-goals**

- Reading history, bookmarks, or "continue where you left off". A book always opens at its cover.
- Reading the cover or the end page aloud. No voice is made for them.
- Previewing a book that is not approved. Item 9 decides whether a grown-up may, and how.
- Watch, the story video (item 16).
- The app pages around it, the Settings screen, and choosing a voice (items 3, 12, 14).

**Anti-goals** (a failure even if it works)

- A child meets an error message, a dead end, or a screen that waits on a sound.
- A stale narration plays, or the wrong page's voice is heard.
- What the parent typed (the idea, the story plan) or the owner's id reaches the browser of whoever is reading.
- Anything stored on the device or sent anywhere about the reading.

## 3. Approaches

1. **Our own component (picked by the engineer).** Real page elements, GSAP only for movement, and the rules in one piece of plain code. We write the page turn ourselves; the mockup showed it is small.
2. **A flip-book library.** A fancier paper curl, but a new dependency that controls the page, so the lit word, the tap, reduced motion, and the phone's slide all have to work around it.
3. **One animation timeline for the whole book.** Everything in step by design, but a child who goes back, pauses, or taps keeps breaking it. It suits the story video better.

## 4. What the item owns

- `packages/ui/read-mode/`, exported as `@swistory/ui/read-mode` (the export exists already).
- One dependency line in `packages/ui/package.json`: `@swistory/story-engine`, for the book's types and, in tests, the sample book **(my call)**. The lock file changes with it.
- Its own lines in `packages/ui/AGENTS.md`.

It does not touch `apps/creator` in the cloud stage, and it needs no migration and no environment value.

## 5. What an app gives it

```tsx
const readBook = toReadBook(bookView, { voiceId });

<ReadMode
  book={readBook}
  settings={{ movement, tapSounds, autoPageTurn }}
  backHref="/books"
  moreBooksHref="/books"       // optional
  closingVerseText="..."       // optional
/>
```

- **`toReadBook`** runs on the server. It takes a `BookView` and returns a small plain object with only what reading needs: the title, the kind, the references, the value, the translation, the questions, the age band, the cover art, and for each page its number, words, picture, picture description, tap target, and at most one narration. **(my call)** Passing a whole `BookView` to a browser component would send the owner's id, the idea, the story plan, and the faithfulness notes to every reader, including one with a private link.
- It throws for a book that is not `approved`, or for a missing cover or page picture. Callers already read approved books only; this is the second lock.
- **Which narration:** the one in `voiceId` if the page has it and it is not stale; otherwise the page's first one that is not stale; otherwise none **(my call)**. So the sample book, recorded in the voice `sample`, still reads aloud for a parent who picked another voice.
- **`settings`** has the names of the account settings. swistories.com passes the owner's or the defaults. `ReadMode` never reads or writes settings itself.
- **`backHref`** is where Home goes. **`moreBooksHref`** is where More books goes; with none, that button is not shown (the sample page has no other books) **(my call)**.
- **`closingVerseText`** is the verse's words from the lookup (item 5). With none, the end page shows the reference alone. Read mode never makes up or stores verse words.
- **The file addresses must outlive the reading.** A real book's addresses are signed and expire. The caller signs them for 12 hours when it builds the `BookView` for Read mode **(my call)**, so a tablet left open over a nap still reads. Read mode has no way to ask for new ones; past that, a page acts as one whose picture or voice will not load, and opening the book again fixes it. The handoff file repeats this for items 3 and 14. The sample's addresses never expire, so no test here shows it.
- Home and More books are plain links, so this package needs no router **(my call)**.

`toReadBook` must be callable from server code, so it lives in a file without `"use client"`.

## 6. The screens

The background is the deep blue (`swi-primary`), the whole window, with no app header. The mockup's look is in section 12.

### Two layouts

- **Beside** (a landscape window: a tablet lying down, a desktop): the picture on the left, the words on the right, on one white sheet like an open book.
- **Stacked** (a portrait window: a phone, a tablet held up): the picture on top, the words below, on one white sheet.

The window's orientation decides, by CSS **(my call)**. Beside is drawn for 1024 by 768 first, stacked for 360 wide first. On a wide desktop the sheet stops growing and stays centred. A phone on its side gets the beside layout with a slim top bar and no title.

### The cover

The cover art with no title on it (`cover.art`), and beside or below it: the title as text; the line "A Bible story · Luke 15:3-7" or "A character-building story · Honesty"; **Read to me** (yellow); **I will read it myself** (white). Home at the top.

- Both go to page 1. Read to me starts the voice; the other does not.
- The Bible reference is always shown here, whatever the cover's `showReference` says, which is about the drawn cover **(my call)**: a Bible story always carries its reference.
- With no narration on any page, only one button shows: **Read the book** **(my call)**.

### A page

- **Top:** Home; the title; "Page 3 of 6" ("3 of 6" when stacked). Story pages only are counted.
- **The picture, whole.** Pictures are 4 wide by 3 high. The source mock cropped them, which cut into a tap target on the sample's page 3. A picture of another shape is shown whole inside the same frame.
- **A picture that is slow or will not load (my call):** the frame keeps its place in a plain pale blue (`swi-ground`), with no broken picture icon, no message, and no description shown on the screen. The picture fades in if it arrives. A turn never waits for a picture, the voice does not either, and the tap still answers. The cover and the end do the same.
- **Under the picture:** "Tap the lost sheep!" from the tap target's label. It sits below, not on the picture, where it covered the thing it named.
- **The words**, larger for younger children **(my call; first guesses the builder may tune to fit)**:

| Age band | Beside | Stacked |
|---|---|---|
| 3 to 5 | 30px | 24px |
| 6 to 8 | 24px | 20px |
| 9 to 12 | 19px | 18px |

- The fixture `longestPage` (90 words) fits without scrolling at 1024 by 768. Where words do not fit, only the words scroll; the picture and the buttons stay. While the voice reads, the lit word is kept in view.
- **Bottom:** Back (round), Read to me or Pause (yellow), a dot per page, Next. When stacked there are no dots and Next is round. Back on page 1 goes to the cover. Next on the last page goes to the end. The dots are not buttons.
- A swipe left or right on the page, and the arrow keys, also turn it. A swipe is not a tap. Scrolling the words up and down is not a swipe.

### The end

The same single white sheet as a page, so the turn works the same: the cover art where the picture goes, with no tap and no tap label **(my call; the source mock had two separate cards)**. Beside or below it: "The End"; then:

- a Bible story: "This story is from the Bible: Luke 15:3-7";
- a closing verse, when the book has one: its words when given, with the reference and the translation (WEB or KJV). A character-building story always has one. It is never called a Bible story;
- "Talk about it" and the questions;
- **Read again** (goes to the cover), **More books**, and Back.

As on a page, only the words scroll when they do not fit, and the buttons stay. An end page can hold five long questions and a verse.

The voice does not read this page: it is for the child and the grown-up to talk about.

### Sizes

The page and cover buttons are at least 72px high. Home and the tap label may be smaller, never under 44px **(my call)**: the engineer saw both in the mockup, and neither is needed to read.

## 7. Read to me

One press lasts the whole book.

- Reading is **on** or **off** for the book, apart from whether a voice is sounding now. Read to me turns it on; Pause turns it off; reaching the end or going back to the cover turns it off.
- While on, arriving at a page plays that page's voice from the start, once the turn has finished.
- When a page's voice ends, the book waits. Next turns yellow and pulses gently. The button says Read to me again; pressing it reads the same page again.
- **Auto page turn on:** the page turns by itself 1.5 seconds after the voice ends, and from the last page to the end page, where it stops. The button says Pause during the wait, and pressing it cancels the turn. Auto page turn does nothing when reading is off.
- Pause stops the voice where it is; Read to me carries on from there. Turning a page forgets the place.
- Turning a page stops the old voice at once. Only the page on the screen can be heard, however fast a child presses Next.
- When the window is hidden (another tab, the screen locked), the voice pauses, any waiting turn is cancelled, and reading goes off.
- **A page with no narration:** the button is not shown. Reading stays on, so the next page with a voice reads itself. Auto page turn does not turn a page that has no voice, because the child has not finished it.
- **A sound that will not load or play:** the page acts as one whose voice has ended: no message, the words stay, Next pulses, and Read to me can be pressed to try again. Auto page turn does not turn it. If the browser refuses to play sound without a press, reading goes off.

**The lit word.** The word being spoken has the yellow fill (`swi-accent`), driven by the sound's own clock, not by a timer. It stays lit until the next word starts, and goes when the voice ends.

- The page always shows `page.text` as written, split at its spaces. The timings are one per spoken word, matched by position. When the two counts differ, the voice plays and no word is lit **(my call)**: a wrong word lit teaches a child wrong. The builder handles a mark that stands alone, such as a dash, so that it does not break the match.

**One sound element for the whole book**, first played inside the child's press and then reused **(my call)**. Phones refuse sound that no press started; a new element per page would go silent on page 2.

The next page's picture and voice are fetched ahead, so a turn does not wait.

## 8. The tap

- With a `spot`, only the spot reacts, and it is never smaller than a 72px circle however small the picture. With none, the whole picture reacts, where it was touched.
- It answers with a small bounce of the picture, a burst of stars, and a short chime. As often as they like. A wrong place does nothing.
- It does not stop the voice.
- The chime is made in the browser, not a file, quieter than the voice, and off when `tapSounds` is off.
- The label under the picture is a button that does the same, so a keyboard can too **(my call)**.

## 9. Movement

- **Beside:** a real page turn, a paper page folding over the middle of the sheet, about 1 second. Back folds the other way.
- **Stacked:** the sheet slides, about 0.6 seconds. Back slides the other way.
- Cover to page 1 and back is a soft fade. The last page to the end is a page turn like any other.
- **The picture** drifts and zooms very slowly, at most 7%, starting from the whole picture. A tap spot moves with it. Off when `movement` is off; that setting is only about the picture.
- During a turn, only another turn is ignored (Next, Back, a swipe, the arrow keys). Pause works at once, so the new page stays quiet; Read to me and Home work too **(my call)**. A turn that is interrupted (the window resized or rotated) ends on the right page.
- **Reduced motion on the device:** no turn, no fade, no drift, no bounce, no stars, no pulse; pages change at once, and Next still turns yellow. The lit word, the voice, and the chime stay. Asked before every animation through `shouldSkipAnimations()`, so a change takes effect without a reload.
- GSAP only through `packages/ui/lib/gsap.ts`. Everything is stopped and cleaned up when Read mode leaves the screen, sound included.

## 10. How it is put together

- **The rules** are a plain function with no React, no GSAP, and no sound: the state and an event in, the next state out. Events are the presses, the end or failure of a voice, the end of a turn, the wait running out, and the window being hidden. Everything in section 7 is tested here.
- **The voice**, a small wrapper around the one sound element, reports its clock, its end, and its failures. Tests use a stand-in.
- **The movement** plays a turn and says when it is done. With reduced motion it is done at once.
- **The screens** draw the state.

Accessible without sight or a mouse: every control is a real button or link with a name; the page is announced on a turn ("Page 3 of 6"); the lit word is not announced; focus is not lost on a turn; the picture's alternative text is the page's `illustrationPrompt`, which is a description of the scene **(my call)**.

Colours are tokens only. No new token is expected; if one is needed, it goes in `theme.css` with its contrast test, and the handoff says so.

## 11. Tests and checks

Tests, on the sample book, the honesty story, and `longestPage`:

- every rule in section 7 in the plain function, including: Next pressed quickly several times, Pause during a turn, pause then a turn, a voice that ends during a turn, a page with no narration in the middle, the last page with auto page turn on;
- `toReadBook`: nothing private is in its result (checked against an exact list of fields), a stale narration is never picked, the voice choice, the refusals;
- the screens in jsdom: the cover's two buttons, a page, the end for both kinds of story with and without the verse's words, no More books without an address, no Read to me without a voice;
- the lit word at given clock times, and no lit word when the counts differ;
- the tap in and out of a spot, and with tap sounds off;
- a picture that fails: no message, the page still reads, turns, and answers a tap;
- reduced motion: no GSAP call at all, and the pages still change.

Then lint, typecheck, test, and build. No `db:check`: the schema does not change.

**What the cloud session cannot see**, for the handoff file: how the turn looks, whether the lit word fits the voice, touch, and sound on a real phone.

### The terminal stage

On top of the steps every item shares:

1. **A page to walk it on.** If item 3 is in `dev`, replace the stand-in on `/sample` and `/books/[bookId]/read` with Read mode here, and that is where it is walked. If it is not, use a throwaway page that is not committed; item 3's terminal stage then does the swap, as its design says. Whichever item merges second does it.
2. The sample book from cover to end at 1024 by 768 and at 360 wide; a tablet held up and a phone on its side; `longestPage` in both layouts.
3. The engineer listens with Read to me and checks the lit word against the voice.
4. The page turn, the swipe, the tap, and the voice carrying on to page 2 by touch on a real Android phone.
5. The same with the device's reduce motion setting on.
6. **An iPhone or iPad, if one is at hand.** Safari plays sound only from an address that can serve part of a file (range requests). Check that item 3's `/sample-files` route does. If it does not, that is a fix in the creator app, written in the PR.

## 12. The look

The engineer approved the mockup's look for version 1. The mockup was thrown away; this is what it showed at 1024 by 768. Sizes are a guide, not a test.

- 28px of blue around everything (14px on a phone). Top bar 56px high, bottom bar 72px high, 20px between the parts.
- The sheet: white, 968 by 544, 24px corners. The picture 584 by 438 with 16px corners, 16px from the left and 18px from the top. Under it the tap label: a full-width pill in `swi-accent-soft`, bold 18px, centred.
- The words start 32px right of the picture, bold (semi-bold for 9 to 12), centred top to bottom, left aligned.
- The cover: art 560 by 420 at the left with 24px corners; title in the display font at 46px, white; the line under it 21px, `swi-accent`.
- On a phone: the picture fills the sheet's width with 10px around it; buttons on the cover fill the width.
- Home is a white pill with a house icon and the word; on a phone, a round icon. The page count is a pill in `swi-primary-hover`. The page's dot is a wide yellow pill; pages already read are lighter than pages to come.

`2026-12-24-story-book-mock/mock/11` to `14` show the same screens. Where they differ from this file, this file wins.

## 13. Left to the builder

- The files and names inside `read-mode/`, and the shape of the state.
- How the folding page is drawn, and how React and GSAP share the elements.
- The exact fold, slide, and star timings, and the chime's notes.
- The breakpoints inside each layout, and how a phone on its side is made to fit.

## 14. After Release 1

The engineer will improve Read mode's look and feel after version 1 is out. Nothing here is built ahead for that.

## 15. The calls the agent made

For the engineer to check while reading. Each is marked **(my call)** where it appears.

1. Read mode gets a trimmed book, never the parent's idea, story plan, or id (section 5).
2. If the chosen voice was not made for a page, another voice of that page is used (section 5).
3. More books is hidden when there is nowhere to go, as on the sample (section 5).
4. The window's orientation picks the layout and so the turn: a tablet held upright slides (section 6).
5. The reference always shows on a Bible story's cover screen (section 6).
6. A book with no voice at all has one button on its cover, "Read the book" (section 6).
7. The text sizes for each age band (section 6).
8. No word is lit when the timings do not match the words (section 7).
9. The tap label is also a button (section 8).
10. The scene's description is the picture's alternative text (section 10).
11. Apps sign a book's files for 12 hours for Read mode (section 5).
12. A picture that will not load leaves a plain pale frame, and the reading goes on (section 6).
13. The end is one sheet like a page, as in the mockup (section 6).
14. Pause works during a page turn (section 9).
