# Review, Cover, and Characters

Roadmap item 9. Written 2026-12-27 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent. The engineer chose what a grown-up must do with the faithfulness notes (section 7), asked for the agent's best recommendation on the rest, and agreed to the sixteen calls it listed. Calls made after that, while writing this file, are marked **(my call, not discussed)**.

## 1. Why

Item 8 ends with a press on "Create my story book". This item is everything from that press to a finished book in the grown-up's hands: watching it be made, checking every page and the cover, changing what is wrong, and taking the book away as files.

It is also where the product keeps its first promise: a child never sees a page, a picture, or a cover no adult approved. So each approval must be of exactly what the grown-up was looking at.

Most grown-ups are on a phone, and many are not technical. Every screen says what is waiting for them and what a press will cost.

## 2. Goals, non-goals, anti-goals

**Goals**

- A grown-up goes from the press to an approved book without being told how it is made.
- They can leave at any time and find the book where they left it, from My books.
- Each page, and the cover, is approved as it was shown. A change after approval asks for a new look.
- A Bible story shows what the check found added, beside the page, and the passage's own words to compare.
- Every button that spends credits names the amount and the kind, or says it is free.
- The whole flow runs on the mock providers and the dev worker, with no key.

**Non-goals**

- The story video, and its card on the Share screen: item 16.
- The private link, linking a child's device, and who can see a book: item 14.
- Buying credits, and what "not enough credits" leads to: item 13.
- "Add a character" and "Remove" (the direction design, section 7), and the mock's "Try a new look" for one character (section 9).
- A second faithfulness check after the words change (section 7).
- A new kind of job, or any change to how a job runs: item 6 is built and its folders are its own.

**Anti-goals** (a failure even if it works)

- An approval is saved for something the grown-up was not shown: a fresh read of the page is approved in place of what was on the screen.
- A book, a file, or a download reaches an account that does not own it.
- A download opens for a book that is not wholly approved.
- A press that spends credits does not say how many and which kind.
- Words a grown-up typed are saved without the safety check.
- A Bible verse or passage is shown with words that did not come from the lookup.

## 3. Approaches

| Way | How it works | Verdict |
|---|---|---|
| **1. Screen components in the browser, with server actions, and the rules in plain functions** | As item 8. Each screen holds what is shown; each button calls an action; what a button says and whether it is on is worked out by a plain function, tested with no browser. Progress is read again every two seconds. | **Picked (my call; the engineer handed the agent the how).** Item 6 built `getMaking` to be asked that often. |
| 2. A live connection for progress | The database tells the browser when a row changes | A second way to read a book beside Drizzle, which the repo's rules forbid, for a gain of two seconds |
| 3. Each press is a form post and a new page | | The picture being looked at would jump away on every press; poor on a phone |

## 4. Where things live

| Place | Holds |
|---|---|
| `apps/creator/src/app/(creator)/books/[bookId]/` | The book's page (making or review), and `cover/`, `characters/`, `share/` under it. Replaces the placeholder. |
| `apps/creator/src/app/(creator)/books/[bookId]/download/` | The one route that streams a download (section 10) |
| `apps/creator/src/components/book/` | The screens and their parts |
| `apps/creator/src/lib/` | The rules as plain functions: what each state says, what each button costs, the words for each failure |
| `apps/creator/src/server/book-actions.ts` and beside it | The server actions, and the reads behind the pages |
| `apps/creator/next.config.ts` | `serverExternalPackages: ["pdfkit", "@napi-rs/canvas"]`, which item 7 found a real build needs |
| `apps/creator/src/components/book-card.tsx`, `src/app/(creator)/books/page.tsx` | Changed only for a stopped book's badge and button (section 6) |
| `apps/creator/src/app/books/[bookId]/read/page.tsx`, `src/app/sample/page.tsx` | Changed only to pass the closing verse's words, and where Back leads (section 11) |
| `apps/creator/AGENTS.md` | The lines for what this adds |

No change outside `apps/creator`. No migration, no new environment value, no new package. The file names inside these folders are the builder's.

**After item 8, on top of it (my call, not discussed).** Item 8 also changes the My books card. So in the cloud session, where item 8 is built first, this item's branch `feat/review` starts from `docs/review-design` and brings in `feat/create` as well as `dev`. Its PR is opened after item 8's is merged, so it shows only its own work. Item 8 does not touch `/books/[bookId]`; this item does not touch `/create`.

**The order of the build**, so that a session that stops early leaves whole slices behind:

1. Making and Review (sections 5 to 8), which reach an approved book once the cover can be approved. The cover's approve button comes with this slice, on a plain cover page.
2. Cover and Characters (section 9).
3. Share, the downloads, Delete, and the three jobs earlier items left (sections 10 and 11).

## 5. The addresses, and what each shows

`/books/<id>` shows what the book needs now **(the engineer agreed)**:

| The book is | The page shows |
|---|---|
| A draft | Goes to `/create?book=<id>` |
| Being made, or stopped, or failed | The making screen (section 6) |
| Ready to check or approved, with a characters job open | The making screen for that job (section 9) |
| Ready to check, or approved | The review screen (section 7) |
| Not this account's, or gone | Goes to My books |

`/books/<id>?check=1` shows the review screen while the book, or a characters job, is still being made, for "Check the pages that are ready" **(my call, not discussed)**. There the grown-up can look and approve, and nothing else: the words, the tap label, the questions, the title, and every button that starts work are off until the making is over, with one line saying so.

A characters job that was stopped or has failed leaves the book ready to check, with some pictures old and some new. It does not hold the grown-up on the making screen: the review screen opens, with a message at the top (section 9) **(my call, not discussed)**.

`/books/<id>/cover`, `/characters`, and `/share` open only for a book that is ready to check or approved; any other state goes to `/books/<id>`.

The header shows step 2, Review, on the making, review, cover, and characters screens, and step 4, Share, on the share screen. Every page reads the book as its owner: `getBook(db, id, { ownerId })`.

**Reading again.** While a job of the book is open, the screen asks the server again every two seconds, through an action that answers with `getMaking`, `getOpenParts`, and the book as a `BookView`. It stops asking when nothing is open, and when the tab is hidden. Picture addresses are short-lived and new at each read; the screen keeps showing a picture whose key has not changed, so nothing flickers.

## 6. The making screen

From `mock/07-generating.html`, on `getMaking`.

- **The heading:** "Making your story book", and under it the title once it is written, the reference or the value, and the style.
- **Four steps:** Story written, Characters drawn, Pictures (with "3 of 7"), Read-aloud voice. Each is waiting, being made, done, or done with some missing.
- **The line:** "You can leave this page. We keep working and the book will be in My books."
- **The cover and each page as a tile:** waiting, drawing now, ready with its picture, or could not be made.
- **"Check the pages that are ready"** appears once the story is written, and opens the review screen. A page can be approved early. Buttons that start new work wait until the book is made, as item 6's design says.
- **When it is done** the screen goes to review by itself.

**Cancel** shows while `cancel.allowed`. It asks first, and the question says what happens to the credits, from `cancel.creditsBack`: "Stop making this book? Your picture credits come back." or "Stop making this book? The pictures have started, so the picture credits do not come back. What is made so far is kept."

**Stopped or failed.** The steps stay as they were, and one message with one button, from `next`:

| `status`, `next.action` | The message | The button |
|---|---|---|
| Stopped, `carry_on` | "You stopped this book. What was made is kept." | "Carry on · free" |
| Stopped, `try_again` | "You stopped this book before its pictures started. Your picture credits came back." | "Try again · 2 picture credits", the number from the price row `next.priceCode` names |
| Failed, `try_again` | The reason, below | The same button |
| Failed, no `next` | The reason, and "This book cannot be made from this plan." | "Back to my idea" is not offered, since the book is no longer a draft; "Delete this book" and "Make a new story" are **(my call, not discussed)** |

**The reasons**, by failure code **(my call, not discussed; the words are the builder's to better)**:

| Code | Words |
|---|---|
| `provider_down`, `run_lost`, `run_failed`, `provider_problem` | "Something went wrong while making your book. Your picture credits came back." |
| `provider_refused`, `picture_blocked` | "We could not make this story as it is written. Your picture credits came back." |
| `passage_missing` | "We could not find this book's Bible passage." |

A failed job gives the credits back (item 6), so the words say so. No provider's message and no code is ever shown.

**In My books** a stopped book says "Stopped" and "Carry on" in place of "Could not be made" and "Try again" (item 6's design asked this of item 9). The list's summary does not carry the last job, and this item changes no store file, so the My books page asks `getMaking` for each book whose state is `failed` **(my call, not discussed)**.

## 7. The review screen

From `mock/08-review.html`.

**The top:** the title, the badge with the kind and the reference or the value, and the age. The line: "Check every page before a child reads it. You can change the words or ask for a new picture."

**The list:** Cover, Page 1 to N, Last page. Each page and the cover says "Approved", "To check", "Being made", or "Could not be made". The cover opens the cover screen. The last page has no badge: the book's shape has no approval for it.

**On a phone** the list is a row of numbered buttons across the top, and the page fills the screen under it **(my call, not discussed)**. On a desktop the list is on the left, the page in the middle, and the characters and the progress on the right, as the mock.

**One page:**

- **The picture.** While a new one is made, a soft cover lies over the old picture, which stays until the new one arrives. A page that could not be drawn shows that, and "New picture · free".
- **The words,** in a box that can be edited, with a count against the most the age allows (`AGE_BANDS`). "Save words" appears when they differ from what is saved.
- **The tap label,** "What the child taps: Tap the sheep!", which can be edited **(the engineer agreed)**: four words at most, as the contract says. Only the label is changed; the object and the spot stay as they are.
- **Three buttons:** "New picture", "Rewrite words", "Approve this page".

**Changing words by hand is free (the engineer agreed).** The action checks them with `screen.check`, saves them with `setPageWords`, and then asks for that page's voice again with `startNarration`, which is free. A refusal by the safety check keeps the old words, with the reason. The page then needs checking again, and so does an approved book: the store does both. "Save words" is off while a job is open for that page.

**A voice that could not be started.** The start can be refused, when the worker is off or the page's earlier voice is still being made, and then the page's voice is missing or out of date. The words are saved all the same. Whenever a page has no voice that fits its words and no job is open, the review screen shows one line above the list: "Some pages have no read-aloud voice yet." with "Make the voices · free", which calls `startNarration` for the whole book **(my call, not discussed)**. A book can be approved without a voice, as item 6's design allows; the line stays until the voices are made.

Beside the words box, once they are edited, item 5's line: "Please use your own words here. Most Bible versions need their publisher's permission."

**The buttons that start a job** name their cost, from the price row, or say free:

| Button | Calls | Says |
|---|---|---|
| New picture | `startPagePicture` | "New picture · 1 picture credit", or "New picture · free" when `getOpenParts` says `newPictureFree` |
| Rewrite words | `startPageWords` | "Rewrite words · 1 picture credit" |
| Draw the missing pictures | `startMissingPictures` | Shown above the list when `next.action` is `missing_pictures`: "Draw the missing pictures · free" |

When the last try for a new picture failed and the old one was kept (`lastTryFailed`), a line under the picture says so: "The new picture could not be made. Your picture credit came back."

**A refusal to start** is answered in plain words, and nothing changes:

| The start says | The screen says |
|---|---|
| `busy` | "Something is still being made for this page. Try again in a moment." |
| `not_switched_on` | "Making books is not switched on here yet." |
| `not_enough_credits` | "You do not have enough picture credits." Item 13 builds the way to get more. |
| `wrong_state`, `nothing_to_do`, `not_found` | The screen reads the book again and shows it as it is |

**Approve this page** sends what the screen was showing, the words, the tap label, and the picture, to `approvePage(db, page.id, seen)`. Never a fresh read. The store's `changed` error means the page changed meanwhile: the screen shows it again and says "This page changed. Please look again." The button is off while the page has unsaved words, no ready picture, or a job open.

**The faithfulness notes (the engineer's choice).** For a Bible story, the notes of the page being looked at are listed beside it, under "Added to the Bible passage". Nothing is required of the grown-up: they read and decide. A page with no notes says "Nothing added that we could find." Before the check has run, the place is empty.

Under the notes, always: "These notes are from the last check of this page. Words you change by hand are not checked again." **(my call, not discussed.** The engineer agreed to mark the notes of a changed page. "Rewrite words" does check the page again and replaces its notes. A change by hand does not, and nothing in the data says when one was made after the check; this item adds no column. So the line is shown on every page with notes instead.)

**"Read the passage"** beside a Bible story opens the passage's own words, from `lookUpPassage` with the book's reference and its Bible, under the reference and the Bible's name **(the engineer agreed)**.

**The last page** shows the closing verse, its words from `lookUpClosingVerse`, and the Talk about it questions. The questions can be edited: one to five, each checked with `screen.check`, saved with `setQuestions`. The store does not ask for a new check of the book after that.

**The characters,** on the right or under the page on a phone: each one's picture, name, and look, "These stay the same on every page", and "Edit characters".

**The progress:** "3 of 7 approved" with a bar; the cover counts as one. **"Approve all and open book"** is on only when every picture and the cover's art are ready, no job is open, and nothing is unsaved. It asks first, "Approve every page and the cover? Do this only if you have looked at each one." **(my call, not discussed)**, then sends everything the screen was showing to `approveAll(db, book.id, seen)` and opens Read mode, `/books/<id>/read` **(the engineer agreed)**. A `changed` error is answered as for one page.

**An approved book that is opened here** says first: "This book is approved. Changing it means checking it again." **(the engineer agreed)**

## 8. The cover's approval

The cover is approved on the cover screen (section 9), with `approveCover(db, book.id, seen)`: the title, the position, whether the reference shows, the art, and the titled picture, as shown. The first slice of the build ships that button on a plain page with the cover's picture, so that a book can be approved before the rest of the cover screen exists.

**The cover with its title must exist before anything is approved (my call, not discussed).** No job draws it: after a book is made, after "New cover picture", and after the characters are redrawn, the cover has art and no titled picture, and the store would let it be approved like that. The PDF draws the title itself, so a title nobody was shown would be printed. So:

- **The app draws it.** When a screen reads a book whose cover art is ready and whose titled picture is missing, it calls one action that draws the title with `drawCoverTitle`, puts the file in the file store, and saves it with `setCoverTitle`. Never while a page is being loaded, since it writes. `setCoverTitle` asks for a new check of the cover, which harms nothing here: a cover without its titled picture is never approved, by the next rule.
- **"Approve cover" and "Approve all and open book" are off until the titled picture exists,** and both actions refuse without it, whatever the browser sends.
- **Every picture of the cover a grown-up sees is the titled one:** in the review list, on the cover screen, on the share screen. The making screen's tile may show the art.

## 9. Cover and Characters

**The cover**, from `mock/09-cover.html`. "Back to pages" leads to review.

- **The picture** is the cover with its title on it, made by `drawCoverTitle` on the server and saved with `setCoverTitle`: never drawn in the browser, so what is approved is what prints.
- **Title:** a text box and "Save title". The title is checked with `screen.check`, saved with `setTitle`, and the cover is drawn again. It is drawn on "Save title", not at every key **(my call, not discussed)**.
- **Where the title sits:** Top or Bottom. **Show the Bible reference on the cover:** a switch, for a Bible story only. Each takes effect at once and the cover is drawn again.
- **"New cover picture"** with its cost, from `startCover`, free when `getOpenParts` says so. The old art stays until the new one arrives.
- **"Approve cover"** (section 8). Any of the changes above means the cover needs approving again; the store does that.
- **Downloads:** "With title" and "Picture only". They open only when the whole book is approved; before that a line says "You can download the cover once every page is approved."

The line from the mock stays: "The cover picture is drawn without words. We place the title on top, so it is always spelled correctly and easy to change."

**Characters**, from `mock/10-characters.html`. "Back to pages" leads to review.

- One card for each character: the picture, the name, and "How this character looks", both editable within the contract's limits.
- **No "Add a character", no "Remove", and no "Try a new look" (the engineer agreed).** A new look comes from changing the description.
- **One button,** "Save and redraw pictures · 3 picture credits", the number from the price row `cost:characters`, off until something differs. Above it: "Saving a change redraws every picture in this book. Pages you already approved will need checking again."
- The names and looks are checked with `screen.check`, then `startCharacters` takes the changes, and the grown-up is sent to `/books/<id>`, which shows the making screen for that job while it is open: the characters and pictures steps, and Cancel, with the same words as section 6. `getMaking` answers for a characters job as it does for a book.
- **After a stop or a failure** the review screen opens, with a message at the top: "Not every picture was drawn again. Some pages still show the old look." and one button from `next`, "Carry on · free" or "Try again · 3 picture credits", through `continueCharacters`. A failure adds the reason in section 6's words. The message stays until the job is carried on or tried again; the pages can be checked and changed meanwhile.
- "Cancel" on the form leaves the page with nothing changed.

## 10. Share, and the downloads

From `mock/15-share.html` and item 7's design, section 8. For a book that is ready to check or approved.

- **The book's card:** the cover, the title, the badges, and "All pages approved" or "3 of 7 approved". "Read the book", on only when the book is approved. "Edit pages", which leads to review.
- **Download,** open only when the whole book is approved; before that: "You can download your book once every page and the cover are approved."
  - The main button: "Download the whole book (PDF)", with "Cover, every page, and the end page."
  - Below it, smaller: "Cover with title", "Cover without title", and each page's picture as a small tile with its own "Download".
  - Downloads are free. Each button says "Getting it ready..." while it works.
- **No video card, no private link, and no list of books** (items 16 and 14; My books is one page).
- **Delete this book** (section 11).

**The route.** One GET route under the book reads the book as its owner, calls `makeBookPdf`, `makeCoverPicture`, or `makePagePicture`, and **streams** the answer: the hosting refuses a plain answer over 4.5 MB. It names the file with `Content-Disposition` from the download's own name, and tells the browser not to keep a copy. What is asked for is checked with Zod. A `DownloadError` becomes a plain message that names the part, never a file key; a book that is not approved answers "not approved" and no file. The route awaits the gate itself.

## 11. The three jobs earlier items left

- **The closing verse in Read mode.** The creator's read page and the sample page pass `closingVerseText` to `ReadMode`, from `lookUpClosingVerse` with the book's closing verse and its Bible. With no closing verse, or one the lookup does not find, nothing is passed. Back on the creator's read page leads to `/books/<id>/share`.
- **A stopped book in My books** (section 6).
- **Delete (the engineer agreed).** "Delete this book" is on the share screen, and on the making screen when the book has failed or was stopped. The question names the book: "Delete The Shepherd and the One Lost Sheep? This cannot be undone." The action reads the book as its owner, refuses while any job of the book is open, and calls `deleteBook`. Item 8 gave a draft its own Delete in My books; this one is for every other state.

## 12. What other items need to know

- **Item 10** fills the faithfulness notes with real ones, one page number each. A second check after the words change is not built; if it is wanted, it is a new job, and item 6's folders.
- **Item 11** gives the pictures. A cover's scene leaves a calm area where the title goes (item 7's design).
- **Item 12** gives the voices. A page whose words changed has its voice made again by itself.
- **Item 13** builds what "not enough credits" leads to, and replaces the placeholder numbers. Every cost here is read from a price row, so no screen changes.
- **Item 14** adds who can see a book and the private link to the share screen.

## 13. Tests

Built test first, on the mocks and the test database. Jobs are started with a fake for the background runs, as item 6's tests do.

- **The rules:** what the page shows for each state of a book; each row of the stopped and failed table; each failure code's words; every button's cost and "free"; when "Approve this page" and "Approve all" are on.
- **Approval:** a page, the cover, and all of them are approved with what was shown; a page changed meanwhile is refused and shown again; another account's book is refused.
- **Words by hand:** saved after the safety check, refused by it, the page and an approved book needing a new check, the voice asked for again; the tap label and the questions the same way.
- **The starts:** each button calls its start, and each refusal has its words.
- **The cover:** a title, a position, and the reference switch each draw the cover again and save it; approving takes what was shown.
- **Characters:** only the changed ones are sent; nothing changed starts nothing; an open job shows the making screen, a stopped or failed one the review screen with its message.
- **The titled cover:** drawn when it is missing; no approval of the cover or of all without it; a look-only review while the book is being made; the voices line and its button.
- **The downloads route:** each file for the owner of an approved book, with its name and no stored copy; refused for a book not approved, for another account, and for a page that does not exist.
- **Delete:** the owner's book goes; refused for another account and while a job is open.
- **My books:** a stopped book's badge and button. **Read:** the closing verse's words are passed.
- **The screens** (jsdom): the phone's page row, the soft cover over an old picture, the notes and their line, the cancel question's two wordings.
- The repo's guards stay green.

## 14. The terminal stage

The roadmap's list for item 9, plus what this design added:

- With the dev worker running, walk from "Create my story book" through the making screen to an approved book.
- Leave during the making and come back from My books. Cancel one before the pictures and one after; "Carry on" and "Try again" each with its words; a stopped book in My books.
- Make one stage fail (`PROVIDER_PICTURE=mock:fail`) and read the failed screen.
- On one page: approve, a new picture, rewrite words, words changed by hand, the tap label.
- Edit an approved page and see the page and the book need checking again.
- The faithfulness notes and "Read the passage" on a Bible story; the last page's closing verse and questions.
- The title at the top and the bottom of the cover, the reference on and off, a new cover picture.
- The character screen's warning and its cost; a changed look redraws the book.
- Every download on the share screen, from a real build; none before the book is approved.
- Delete a book. The closing verse at the end of Read mode.
- Desktop and 360 wide.

## 15. Left to the builder

The file and component names inside the folders of section 4; how each screen holds its state; the exact words of any message this file does not give, in the product's voice (AGENTS.md, Copy); the look of the soft cover, the tiles, and the progress bar; how the route streams; how a read finds whether a job of the book is open; the order of work inside each slice.
