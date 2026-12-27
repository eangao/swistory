# Create and the story plan

Roadmap item 8. Written 2026-12-27 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent. The engineer chose when a draft is saved (section 5), asked for the agent's best recommendation on the rest, and agreed to the thirteen calls it listed. Calls made after that, while writing this file, are marked **(my call, not discussed)**.

## 1. Why

This is the first screen of the product that does something: a parent, a teacher, or a children's ministry leader turns one line into a story plan they understand, and starts their book. Today `/create` is a placeholder.

Most of them are on a phone, and many are not technical. So the screen asks for little, explains each choice in a few words, never loses what they wrote, and never spends a credit without saying how many and which kind.

## 2. Goals, non-goals, anti-goals

**Goals**

- From an empty box to "Create my story book" with no setting the grown-up does not understand.
- A Bible story always carries a reference the Bible lookup has proved. A character-building story is never shown as a Bible story.
- A grown-up who leaves the page finds their idea and plan again in My books, on any device.
- The whole screen works on the mock providers, with no key.

**Non-goals**

- The making screen and everything after the press: item 9. After a start, the grown-up lands on `/books/[bookId]`, a placeholder until item 9.
- The words a real model writes, and its prompts: item 10.
- The real style thumbnails: item 11. How Jesus is pictured and the voices are Settings' and items 11 and 12's.
- "Not enough credits", the free first book, and buying credits: item 13.
- A limit on how many plans or ideas a grown-up may ask for (section 12).

**Anti-goals** (a failure even if it works)

- A Bible reference the lookup did not prove is shown, saved, or sent to the making job.
- A plan the safety check refused starts a book.
- A draft is changed or deleted by an account that does not own it.
- The idea or the plan is lost by a reload, a change of app on a phone, or a failed save that says nothing.
- A number of credits is typed in code or copy.

## 3. Approaches

| Way | How it works | Verdict |
|---|---|---|
| **1. One screen component in the browser, with server actions** | The screen holds what the grown-up has chosen. Each button calls a server action. The rules sit in one plain function, tested with no browser. | **Picked (my call; the engineer handed the agent the how).** It fits a screen with many small states and spinners, and it is how Settings and consent are built. |
| 2. Every step is a form post | The page is drawn again from the saved draft after each press | Nothing is saved before a plan exists, so the idea would travel in the address; slow and jumpy on a phone |
| 3. Everything in the browser, one save at the end | | Ruled out by the engineer's choice in section 5 |

## 4. Where things live

| Place | Holds |
|---|---|
| `apps/creator/src/app/(creator)/create/` | The page. It replaces the placeholder. |
| `apps/creator/src/components/create/` | The screen and its parts |
| `apps/creator/src/lib/create-state.ts` | The screen's rules as one plain function (section 6) |
| `apps/creator/src/lib/idea-choices.ts` | The chips (section 9) |
| `apps/creator/src/server/create-actions.ts`, `src/server/plan.ts` | The server actions, and the calls behind them |
| `apps/creator/src/components/book-card.tsx`, `src/app/(creator)/books/page.tsx` | Item 3's, already merged. Changed only for a draft's card: the idea's first words, and Delete (section 5). |
| `packages/story-engine/store/write-book.ts`, `store/index.ts`, and their test | One new function, `setChoices` (section 5) |
| `packages/story-engine/store/cards.ts` and its test | The list behind My books also carries each book's idea, so a draft's card can show it (section 5) |

**The engineer allowed these two changes outside `apps/creator`, and no other.** Both are in merged code that no open item owns.
| `apps/creator/AGENTS.md`, `packages/story-engine/AGENTS.md` | The lines for what this adds |

The file names inside these folders are the builder's. No migration, no new environment value, no new package.

**Beside item 9.** Item 9 owns the book screens under `apps/creator` (`/books/[bookId]` and below) and is built after this item in the same cloud session, on its own branch. This item does not touch `/books/[bookId]`. Item 9 does not touch `/create`.

## 5. Drafts

**The engineer's choice: a draft is saved the moment a plan is ready, and after every change from then on.** Nothing is saved before a plan exists, because a book must have a plan (`bookChoicesSchema`).

- **The first save** calls `createBook` with the choices. The address becomes `/create?book=<id>` without a reload.
- **Every later save** calls the new store function, `setChoices(db, bookId, choices)`. It takes the same `BookChoices` as `createBook`, goes through `changeBook` with `reopens: false`, and refuses a book that is not in `draft` with a `BookStoreError`. Like every store function, it does not ask who is calling: the action reads the book with `getBook(db, id, { ownerId })` first.
- **Every save proves the reference.** The browser sends the whole of the choices, the reference among them, so the save action runs `lookUpPassage` on a Bible story's reference each time and refuses one the lookup does not find. The lookup is plain code and costs nothing. A character-building story's value is the grown-up's own short text and is only checked by the contract **(my call, not discussed)**.
- **What triggers a save (my call, not discussed):** a tap on age, length, or style saves at once. Typing in the idea or the plan saves about a second after the last key, and when the field loses focus. Saves go one after the other; the last one wins. Two tabs on one draft: the last save wins.
- **What the grown-up sees:** a quiet line near the plan, "Saved", "Saving...", or "Could not save. Try again." with a button. A failed save never passes in silence.
- **When there is no plan to save.** A change of kind removes the plan (section 6), and a declined idea or no matching passage shows no plan. The saved draft is then left as it last was, until a new plan is ready and overwrites it. A grown-up who leaves in between returns to the last saved plan **(my call, not discussed)**.
- **An empty plan is not saved.** If the grown-up deletes every word, the screen says "A story plan cannot be empty" and "Create my story book" is off.
- **The Bible for the verses** is the account's setting (`accountSettingsSchema.translation`) at each save **(my call, not discussed)**. It is fixed once the book starts.
- **Opening a draft.** `/create?book=<id>` reads the book as its owner. A draft opens with its idea, plan, badge, age, length, and style. A book in any other state goes to `/books/<id>`. An id that is not the account's book goes to `/create` **(my call, not discussed)**.
- **Several drafts.** `/create` with no id starts a new one. There is no limit on how many a grown-up keeps.
- **A draft's card shows the idea's first words (the engineer's call).** A draft has no title until its story is written, so every draft would read "Untitled story". The card shows the idea in its place, cut at about 80 characters. A book in any other state keeps its title.
- **Delete.** A draft's card in My books gets "Delete", with a question first that names the draft by those words ("Delete this draft? This cannot be undone."). The action reads the book as its owner, refuses any state but `draft`, and calls `deleteBook`. Deleting a book in another state is item 9's to decide.

What is not kept with a draft, since no column holds it and this item adds none **(my call, not discussed)**: the two Suggested styles, and the age and length the plan was written for. A reopened draft shows no Suggested badge and no "written for" note until the plan is written again.

## 6. The screen's rules

One plain function holds them, so they are tested with no browser.

**What the plan card shows**

| State | When | The card |
|---|---|---|
| Hidden | No plan asked for yet | Not shown |
| Writing | After "Write my story plan" or "Try another version" | A spinner, "Writing your story plan..." |
| Ready | A plan came back | The editable plan, the badge, "Try another version" |
| No matching passage | A Bible idea fits no real passage | Section 8 |
| Declined | The safety check or the plan writer refused | The reason, and "Try a different idea". The idea stays in the box. Nothing is saved. |
| Error | The call failed | "Something went wrong. Try again." with a button |

**What a change does to a plan that is ready** (the engineer agreed)

| The grown-up changes | The screen | "Create my story book" |
|---|---|---|
| The kind of story | The plan is removed. The idea stays. "Write my story plan" is ready to press. | Off until a new plan exists |
| The age or the length | The plan stays, with a note, "This plan was written for ages 3 to 5 and 6 pages", and two buttons: "Write it again" and "Keep this plan". "Keep this plan" removes the note. | Stays on |
| The idea | Nothing, until "Write my story plan" is pressed again | Stays on, with the plan shown |
| The picture style | Nothing | Stays on |

Changing the age or the length back to what the plan was written for removes the note **(my call, not discussed)**.

**The plan's own rules**

- The grown-up may change the plan's words, up to 1,500 characters, with a count shown near the limit **(my call, not discussed; the contract allows 4,000)**. The idea box takes 2,000, the contract's limit, since a pasted passage can be long.
- The badge, "Bible story · Luke 15:3-7" or "Character-building · Kindness", cannot be edited. To change the passage or the value, the grown-up changes the idea and writes the plan again. Under the plan: "You can change these words. Your book is made from this plan."
- "Write my story plan" is off while the idea is empty and shows a spinner while it works. "Try another version" asks for a plan again with the same idea.

**The style tiles.** Eight, from `PICTURE_STYLES`. Before a plan: "We will suggest two once your story plan is ready", and the first tile is selected. When a plan arrives, its two `suggestedStyleIds` get a "Suggested" badge and the first of them is selected, unless the grown-up has already tapped a style themselves.

**The start button.** Off until a plan is ready, with "Write a story plan first" under it. Section 10 has its words and what it does.

## 7. Writing the plan

"Write my story plan" calls one action. In order:

1. **Check the input** with Zod: the kind, the idea, the age, the length.
2. **The safety check:** `screen.check({ text: idea })`. Not allowed means Declined, with the check's reason, or "That idea is not one we can make into a children's book. Try a different one." when it gives none.
3. **The plan:** `story_plan.writePlan` with every style id. It answers `ready`, `no_match`, or `declined`.
4. **Prove every reference** with `lookUpPassage(reference, translation)` from `@swistory/story-engine/bible`: the plan's own, and each of the two nearest ones.
   - A ready Bible plan whose reference the lookup does not find is not shown. The grown-up sees: "We could not find a Bible passage for this idea. Try saying it another way." with "Make it a character-building story instead". When the lookup's reason is that the passage is too long: "That passage is too long for one book. Try one part of it." **(my call, not discussed)**
   - A nearest passage the lookup does not find is left out. With none left, the same message as above.
5. **Answer the screen.** For a ready plan: the plan, the reference or the value, and the two suggested styles.

Every provider call goes through `recordedCall` with the account's id, and the draft's id when there is one, on the adapters from `resolveProvider(capability, providerEnv())`. With no key set, these are the mocks: an idea with "monster" is declined, and a Bible idea with "dragon" has no matching passage.

**What the mocks cannot show.** The mock plan writer answers with the sample's passage whatever the idea, and the mock helpers answer with fixed ideas whatever the chips. So on the mocks, a tap on "Matthew 21:1-11" gives a plan with the sample's badge. That is accepted: the mocks are item 2's and fixed. Tests hold the flow, and the handoff file says so for the terminal walk.

A provider that fails or takes too long is the Error state. The action never throws a provider's message at the screen. A real plan can take many seconds: the builder gives the page the time limit it needs, and the button keeps its spinner.

## 8. No matching passage

In place of the plan, from `mock/06-create-no-match.html`:

- A heading, "We could not find this story in the Bible", and a line: "Bible stories here always stay true to the Bible. You could choose one of these instead:"
- **The passages the lookup proved**, up to two. Each is a button with the reference and the passage's first words from the lookup, cut at about 120 characters. The contract gives no title for a passage, so none is shown **(my call, not discussed)**.
- Tapping one puts "The story in Matthew 21:1-11" in the idea box, in place of the idea, and writes a plan for it **(my call, not discussed: `writePlan` takes an idea, and has no field for a chosen passage)**.
- **"Make it a character-building story instead"** changes the kind, keeps the idea, and writes a plan.

## 9. The helpers, and the notices

**The chips.** Fixed lists in one file, a tap to choose and a tap to clear, one chip a group. They feed `story_plan.ideaFromChoices`.

| Kind of story | Groups shown |
|---|---|
| Bible story | A Bible character; Teach a value |
| Character-building story | Teach a value; Main character; Place |

The lists **(my call, not discussed; the mock shows four of each, and the engineer may change any)**:

- **Teach a value:** Kindness, Honesty, Forgiveness, Courage, Sharing, Thankfulness, Patience, Obedience.
- **A Bible character:** Jesus, David, Esther, Daniel, Ruth, Noah, Moses, Joseph, Jonah, Mary.
- **Main character:** An animal, A child, Two friends, A family.
- **Place:** A farm, A village, A school, By the sea.

"Write the idea for me" is off until one chip is chosen. A chip is from a fixed list, so no safety check runs here.

**Inspire me.** `story_plan.suggestIdeas` with the kind and the age. It is not asked for when the page opens, since each call will cost real money: the grown-up presses "Inspire me" for three ideas, then "Three new ideas" **(my call, not discussed; the mock shows three at once)**. Tapping an idea fills the box.

**Filling the box.** Both helpers fill an empty box at once. When the box has words, the screen asks first: "Replace your idea?"

**On a phone** the helpers sit under the idea card, closed, behind "Help me write an idea". On a desktop they are the right column, open.

**The two notices**, in the words of item 5's design (its section 9), under the idea box:

- When Bible story is chosen: "You can paste a passage from any Bible as an idea. The verses in your book always come from the World English Bible or the King James Version. Most other versions need their publisher's permission."
- When `findOtherVersion` finds a version in the idea: "You mentioned the NIV. swiStories does not offer that version. Verses in this book will come from the World English Bible." with the name found and the account's own Bible. It is worked out on the server **(my call, not discussed)**: `@swistory/story-engine/bible` is not safe in a browser bundle, and a browser-safe way in would be a change in a folder this item does not own. So the action that writes the plan answers with the version it found, and the page does the same when it opens a draft. The notice shows after "Write my story plan", not while typing.

The mock's line "Pictures are made with ..." is left out: no vendor or model name in product copy.

## 10. "Create my story book"

**Its words.** The button names the amount and the kind: "Create my story book · 1 picture credit", or "2 picture credits". The number is the `credits` of the price row `cost:book:<length>`, so it changes with the length. The page reads the three rows when it opens. With a row missing, the button is off and says "Prices are not set up yet" **(my call, not discussed)**. No number is written in code or copy; tests seed the rows with `seedPlaceholderPrices`.

**What the press does**, in one action:

1. Read the draft as its owner. Save what the screen holds, so nothing typed in the last second is lost.
2. **The safety check on the plan:** `screen.check({ text: plan })`. Refused: stay on Create, with the reason by the plan.
3. **A Bible story's reference is proved again** by the lookup. A reference is never taken on trust from the browser.
4. `startBook({ accountId, bookId })` from `src/server/making.ts`.
5. Started: go to `/books/<id>`.

**A refusal** keeps the grown-up on Create, with the draft as it was:

| `startBook` says | The screen says |
|---|---|
| `not_switched_on` | "Making books is not switched on here yet." |
| `busy`, `wrong_state`, `nothing_to_do` | "This book has already been started." with a link to it |
| `not_found` | "This draft is gone." with a link to My books |
| `not_enough_credits` | "You do not have enough picture credits." Item 13 builds the way to get more; until then a start is never refused for credits. |

The button is off while the press is working, so a second press starts nothing.

## 11. Look, and the states of the page

The look is the mock's: `mock/04-create-start.html`, `05-create-prompt-ready.html`, `06-create-no-match.html`, with "story plan" in place of "story prompt" and no "generate" anywhere. Tokens only. The header shows step 1, Idea (`CreatorShell` with `step="idea"`).

- **Desktop:** two columns, the helpers on the right.
- **Phone, 360 wide:** one column in this order: heading, kind, idea, helpers (closed), plan, age, length, style, the start button. Every control is at least 44 pixels high. Style tiles go two to a row.
- **Loading:** the signed in pages' own loading screen. **Error:** each call has its own message and a way to try again. **Sample mode:** the header's badge, already there.
- **Style thumbnails** are stand-ins until item 11: a plain tile with the style's name. The tile takes a picture address or nothing, from one small function, so item 11 changes one place (section 12).
- Selected states use an outline or a fill, never colour alone. Spinners and messages are announced to a screen reader.

## 12. What other items need to know

- **Item 9** replaces `/books/[bookId]`, where a started book lands. It may widen Delete to other states.
- **Item 10** gets ideas such as "The story in Matthew 21:1-11" and pasted passages, and must write a plan for both. Its plan writer answers `no_match` only for a Bible idea.
- **Item 11** makes the eight thumbnails and puts them into the tile through the one function this item leaves for it.
- **Item 13** adds a cap on free plan and idea requests before a real provider reaches a deployment: each "Write my story plan", "Try another version", "Inspire me", and "Write the idea for me" costs real money and no credits **(the engineer agreed it belongs there)**. It also builds what "not enough credits" leads to.

## 13. Tests

Built test first, on the mocks and the test database.

- **The rules** (section 6): every row of both tables, the note that comes and goes, the Suggested badges, the style kept when the grown-up chose one.
- **Writing the plan:** ready for both kinds, declined by the safety check and by the plan writer, no matching passage, a made-up reference refused by the lookup, a nearest passage the lookup refuses left out, a provider failure. Each call leaves its `provider_calls` row.
- **Drafts:** the first save makes a book, a later one changes it, another account's book is refused, a book that is not a draft is refused, an empty plan is refused, a draft opens with what was saved. `setChoices` has its own store tests.
- **Delete:** the owner's draft goes; another account's, and a book in another state, are refused. A draft's card shows its idea; another book's shows its title.
- **The start:** the plan checked, the reference proved again, each refusal's message, the cost from the price row, the missing row.
- **The screen** (jsdom): the button states, the phone's closed helpers, "Replace your idea?", both notices.
- The repo's guards stay green: every page and action awaits the gate, no colour outside the tokens, no banned word in copy.

## 14. The terminal stage

The roadmap's list for item 8, plus what this design added:

- Walk every state at desktop and 360 wide: empty, plan ready, no matching passage, declined, and a plan with the "written for" note after age or length changes.
- The chips and Inspire me fill the idea box, and ask before replacing.
- The cost and the kind of credit show on the button, and change with the length.
- Leave the page with a plan, find the draft in My books, "Keep writing", and see everything back. Open it in a second browser.
- Delete a draft from My books.
- Both notices under the idea box.
- With the dev worker running, press "Create my story book" and land on the book's page; with it off, see the refusal.
- Signed in on the dev project.

## 15. Left to the builder

The file and component names inside the folders of section 4; how the screen's state is held; the exact wait before a save; the spinner and the saved line's look; the stand-in tile's look; the words of any message this file does not give, in the product's voice (AGENTS.md, Copy); the order of work.
