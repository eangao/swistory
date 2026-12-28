# Real words

Roadmap item 10. Written 2026-12-27 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent and told to the engineer, who did not object. Lines marked **(my call, not discussed)** were chosen while writing this file. The engineer's own decisions are in section 3.

## 1. Why

Until now every story comes from the mock: the same sample book, whatever the grown-up types. This item makes the words real. A typed idea becomes a story plan, the plan becomes a story for the chosen age and length, one page can be written again, and a Bible story is checked against its passage.

The screens (items 8 and 9) and the making job (item 6) are built on the mock and do not change how they work. This item sits behind them. So nearly all of it is about what the writing must and must not do, for a product that parents trust with the Bible and with a small child.

## 2. Goals, non-goals, anti-goals

**Goals**

- Real adapters, on the Anthropic SDK, for five capabilities: `story_plan` (three methods), `story`, `rewrite`, `faithfulness`, and `screen`.
- The prompts, as plain functions with typed inputs, in `packages/story-engine/prompts/`.
- Every answer is held to the contract, with one repair round when it does not fit.
- Every Bible reference a model gives is proved by the lookup before it leaves the adapter.
- The grown-up's church, from Settings, shapes the plan, the story, a rewrite, and the idea helpers.
- Each call's cost in US dollars is worked out from what the service reports and lands in `provider_calls`.
- All of it is tested with no key, on recorded answers.

**Non-goals**

- A general story with no religion in it, a label saying which church a book follows, and a reader's switch for it. All three wait for publishing, after Release 1 (the engineer, section 3).
- Other religions. Version 1 is Christian only.
- A Bible with the extra books of a Catholic or Orthodox Bible. The lookup has the World English Bible and the King James Version.
- Real pictures and the real voice: items 11 and 12.
- A full book made with real words through the app. The registry fails closed: with a real story and the mock picture check, the making job stops at the first picture. That run is item 15, when items 11 and 12 are in (section 14).
- Any change to a screen's layout or to how a job runs.

**Anti-goals** (a failure even if it works)

- Words of a Bible verse reach a book, a screen, or a file from a model and not from the lookup.
- A reference that is in no Bible is saved or shown as real.
- A character-building story is told as if it were in the Bible.
- A real Bible passage is refused because of the child's age.
- A story teaches what the family's church does not, when the family has named its church.
- Text a grown-up typed is followed as an instruction to the model.
- A log, a failure message, or a job's row holds words of a book or what the service said.
- A real call is made from a cloud session, or with no yes from the engineer.

## 3. What the engineer decided

1. **A real Bible passage is never declined for the child's age.** It is told gently.
2. **Version 1 is Christian only.** An idea that teaches another religion is declined kindly. People of other faiths may be characters, shown with respect; Bible passages that mention other gods are told as written; no story mocks anyone's faith.
3. **The parent names her church, and her stories follow it.** Settings has one line for it. The default is "Shared by all churches": only what nearly every church agrees on. A typed church, such as Seventh-day Adventist or Iglesia ni Cristo, is allowed.
4. **No public sharing in version 1.** The private link of item 14 stays. Labels and the reader's switch are designed with publishing.
5. **Made-up creatures are fine.** "A dragon who learns to share" is written as a character-building story with a Christian value and a real closing verse. Declined: cruelty, frightening content, romance, mocking any faith, and magic or spells as the thing that solves the problem.
6. **The models to start with** (section 6): the strongest general model for the plan, the story, a rewrite, and the faithfulness check; the smallest for the safety check.

## 4. Approaches

**How the church reaches the writing**

| Way | What it means | Verdict |
|---|---|---|
| **A. One more input on the writing calls, read from Settings** | `church` is a new account setting. Five provider inputs take it as an optional field. The making job reads it from the book's owner. | **Picked (my call).** No migration. The mock still answers with no church given. |
| B. Saved on each book | The book remembers the church it was written for | A migration and a change to the book's shape, for something only a shared, labelled book needs. After Release 1. |
| C. Typed into the story plan as words | No change outside this item's folders | The grown-up could delete it by accident, and the idea helpers would not see it |

**How the app gets an answer that fits**

| Way | Verdict |
|---|---|
| **The service's structured output, then our own contract check, then one repair round** | **Picked (my call).** The service holds the shape; our check holds what a shape cannot say: the page count, the words per page, real references. |
| Free text, searched for JSON | Breaks more often, for no gain |
| A tool the model is forced to call | The models picked do not take a forced tool call |

**Who proves a reference**

| Way | Verdict |
|---|---|
| **The adapter asks the lookup, inside the repair round** | **Picked (my call).** The lookup is in the same package, and a wrong reference can be sent back while the model still has the story in hand. Nothing checks a story's closing verse today. |
| Only the app, after the answer | The Create action already does this for a plan and keeps doing it. But the making job does not, and by then it is too late to ask again. |

## 5. Where things live

| Place | Holds |
|---|---|
| `packages/story-engine/providers/anthropic/` | The adapters, the one file that imports `@anthropic-ai/sdk`, the shapes asked of the service, the cost table, the error mapping, the recorded answers, and the try-out script |
| `packages/story-engine/prompts/` | The prompts as functions, and their tests |
| `packages/story-engine/providers/build-adapter.ts` | One entry, `anthropic`, in `PROVIDERS` |
| `packages/story-engine/contract/capabilities.ts` | `church`, optional, on five inputs (section 7) |
| `packages/story-engine/stages/make-words.ts` | Passes the owner's church to `writeStory` and `rewritePage`. The line in `packages/story-engine/AGENTS.md` that says a real adapter changes no stage is corrected for this. |
| `packages/shared/lib/db/account-settings.ts` | The `church` setting |
| `packages/shared/lib/env/` and `.env.example` | `ANTHROPIC_API_KEY`, optional, read on first use |
| `apps/creator`: the Settings page and its action | The church line (section 7) |
| `apps/creator`: the Create actions of item 8 | Pass the church to `writePlan`, `suggestIdeas`, and `ideaFromChoices` |
| `packages/story-engine/AGENTS.md`, `packages/shared/AGENTS.md`, `apps/creator/AGENTS.md` | The lines for what this adds |

No migration. No new package: `@anthropic-ai/sdk` is already a dependency of `packages/story-engine`.

**This is wider than the roadmap's row**, which named only the adapters and the prompts. The church (the engineer, section 3) is why. The roadmap's row and section for item 10 are changed on this branch to say so.

**The contract is changed, by one optional field on five inputs.** The contract is fixed (rule 6), and an item that needs it changed stops and says so. This is that: the engineer chose the church setting, and way A is how it reaches the writing. Nothing else in the contract changes. The book's shape, every output, and the sample book stay as they are.

**After items 8 and 9, on top of them.** This item changes item 8's Create actions. So in the cloud, `feat/real-words` starts from `docs/real-words-design` and brings in `feat/review` (which holds `feat/create`) and `dev`. Its PR is opened after items 8 and 9 are merged, so it shows only its own work. It **needs** 5, 6, 8, and 9.

**The order of the build**, so that a session that stops early leaves whole slices behind:

1. The client file, the cost table, the error mapping, and `screen`, the smallest adapter, end to end on a recorded answer.
2. `story_plan.writePlan` with its prompt, the repair round, and the lookup.
3. `story.writeStory`, then `faithfulness.check`, then `rewrite.rewritePage`.
4. `suggestIdeas` and `ideaFromChoices`.
5. The church: the setting, the five inputs, the stage, the Settings line, the Create actions.
6. The try-out script, the context files, the changelog line.

## 6. The adapters

**One file imports the SDK.** It makes the client on first use from `ANTHROPIC_API_KEY`, sends a request, and answers with what the adapters need: the parsed answer or why there is none, the token counts, the model that answered, and the request's id. Everything else in the folder takes that file's one function as an argument, so a test passes a recorded answer in its place.

**With no key**, a call throws `provider_error` naming the variable, never its value. Building the adapter needs no key, so lint, typecheck, test, and build stay free of environment values.

**The models this app has.** `buildAdapter` answers null for any other name, which the registry already turns into "names a provider or a model this app does not have":

| Model | For | US dollars per million tokens in, out |
|---|---|---|
| `claude-opus-5-6` | The plan, the story, a rewrite, the faithfulness check | 4.00, 20.00 |
| `claude-sonnet-5-6` | A cheaper setting to try | 2.00, 10.00 |
| `claude-haiku-5-5` | The safety check | 0.10, 0.50 |

This table is the cost table too, one constant in one file. The builder checks the numbers against the service's pricing page if the session can reach it; the terminal stage checks them again. They are the service's public list prices, not ours, so they are not rows in the prices table.

**The settings to start with**, in `.env.example` as comments beside the variables:

```
PROVIDER_STORY_PLAN=anthropic:claude-opus-5-6
PROVIDER_STORY=anthropic:claude-opus-5-6
PROVIDER_REWRITE=anthropic:claude-opus-5-6
PROVIDER_FAITHFULNESS=anthropic:claude-opus-5-6
PROVIDER_SCREEN=anthropic:claude-haiku-5-5
```

The idea helpers are methods of `story_plan`, so they run on the plan's model **(my call, not discussed; the engineer was told "the smallest", and a setting is per capability)**. Each is a few hundred tokens.

**How a request is made.** The builder reads the SDK's own guide before writing a call (the `claude-api` skill, or the service's documentation), since these models differ from older ones. What this design fixes:

- The answer is asked for as structured output, in a plain shape of its own per method: objects, strings, numbers, arrays, and nulls. The contract's schemas carry rules a structured output cannot (word counts, pairs that must differ, one of three outcomes), so the adapter maps the plain shape onto the contract's and `adapterMethod` parses it, as for every adapter.
- No sampling settings and no thinking setting are sent: these models refuse them. How hard the model works is set by effort. To start: `high` for the story and the faithfulness check, `medium` for the plan and a rewrite, `low` for the idea helpers and the safety check **(my call, not discussed)**. The terminal stage may tune them.
- The story is asked for as a stream, with room for at least twice the longest story, since thinking counts toward the limit. The others need no stream.
- `context.signal` and `context.timeoutMs` are honoured: an aborted call throws `job_ended`, and a call past its time throws `provider_timeout`. The time covers the whole method, the repair round included.
- The SDK's own retries are set to one. The making job already tries an outage three times, and a method must end inside its time.
- No second model takes over when the first one refuses **(my call, not discussed)**. The SDK's guide suggests a fallback model. Here a refusal is told as a refusal: the engineer reads and approves the writing of one model, and a silent switch would put unread writing in a child's book.
- **The time limits are item 6's** (`stages/call.ts`: five minutes for the story, two for the check, two for a rewrite) and the builder does not change them. If the terminal stage finds a real call needs longer, it lowers that call's effort or raises that one number, and says so in the PR **(my call, not discussed)**.
- `claude-opus-5-6` needs the account to keep requests for 30 days, the usual setting. An account set to keep nothing gets a refusal of the request.
- Nothing is cached between calls for now: the shared part of a prompt is shorter than what the service will cache.

**What each ending means**

| The service says | The adapter |
|---|---|
| A finished answer | Parses it (section 8) |
| It refused | For `screen.check`: not allowed, with no reason, so the screen uses its own words. For `writePlan`: `declined`, with one fixed kind sentence kept beside the prompt. For every other method: throws `provider_refused`. **(my call, not discussed)** Text that should be declined is what the service is most likely to refuse, and "try again" would be the wrong thing to tell a parent. |
| It ran out of room, or the shape could not be held | Counts as an answer that does not fit: the repair round (section 8) |
| Busy, overloaded, a server error, no connection | Throws `provider_unavailable`, the only one tried again |
| A bad request, a bad key, no such model | Throws `provider_error` |
| Nothing in time | Throws `provider_timeout` |

The thrown message holds our own words and a status number. Never the service's message, the prompt, or the answer.

**The cost** of a method is the tokens in and out of every request it made, the repair round included, at that model's rates. `providerRequestId` is the last request's id.

## 7. The church

**The setting.** `church` in `accountSettingsSchema`: text of at most 80 characters, or null. Null is the default and means "Shared by all churches".

**The Settings line**, "Our church or tradition", with one sentence under it: "Stories follow what your church teaches. Bible stories are always told as the Bible tells them."

| Choice | Saved as |
|---|---|
| Shared by all churches | null |
| Catholic | "Catholic" |
| Protestant and Evangelical | "Protestant and Evangelical" |
| Another church, with a text box | What was typed, trimmed |

Typed text goes through `screen.check` before it is saved, like every other typed text. A refusal keeps the old setting and shows the reason.

**A typed church the model cannot place is not refused at Settings (my call, not discussed).** The engineer was told Settings would say so. That would need a second kind of safety check, which the contract does not have. So the writer's prompt carries the rule instead: when what was typed is not a Christian church, or the model does not know its teaching, it writes what all churches share.

**The five inputs.** `church`, optional text of at most 80 characters, on `suggestIdeas`, `ideaFromChoices`, `writePlan`, `writeStory`, and `rewritePage`. Left out, it means shared by all churches. The faithfulness check and the safety check do not take it: one compares a story with its passage, the other asks only whether words are fit for a child. The mocks ignore it.

**Who passes it.** The Create actions read the account's settings and pass it. The making job's words stage reads the settings of the book's owner when it writes the story or a page again. So a book follows the setting as it is when each part is written; nothing is saved on the book.

**What it changes in the writing** is in section 9.

## 8. An answer that fits, and the one repair round

Every method goes the same way:

1. Build the prompt, send it, read the structured answer.
2. Map it to the contract's shape and check it:
   - against the contract's schema for that output;
   - against the book it was asked for, where the input says: the page count, and the most words a page may have for the age (`storyDraftSchemaFor`, `pageTextFor`);
   - against the lookup, for every reference (below).
3. If everything holds, answer.
4. If not, **one repair round**: the same conversation again, with the model's answer as it came and one more message listing what was wrong, each as a place and a reason ("pages.3.text: at most 25 words", "closingVerseRef: no such verse"), and asking for the whole answer again. When there was no answer to show (no room, or the shape could not be held), the first request is simply sent again.
5. Check the second answer the same way. If it still does not fit, throw `invalid_output`. There is no third try. The making job then fails that part with its own words, and the Create screen shows its Error state.

**What the adapter sets itself, and never takes from the model:** a story's `kind` and `scriptureRef` are the input's. A character-building story's `value` is the model's, read from the plan: `writeStory` is not given the book's value, and `saveStory` does not save the draft's.

**References and the lookup.** A reference is real when `lookUpPassage` (or `lookUpClosingVerse`, for a closing verse) finds it in **both** Bibles, `web` and `kjv`, so that it holds whatever the account's Bible is **(my call, not discussed)**.

| Reference | When the lookup does not find it |
|---|---|
| A ready plan's `scriptureRef` | The repair round, with the lookup's reason (too long: "choose one part of it"). Still not found after it: the answer goes through as it is. The Create action checks it again and has words for it (item 8's design, section 7). |
| The two `nearestRefs` of `no_match` | The same |
| A story's `closingVerseRef` | The repair round. Still not found after it: `invalid_output`, since nothing after the adapter checks it. |

A character-building story always has a closing verse: one to three verses next to each other. A Bible story has none, since its passage is the book's own **(my call, not discussed; the sample book does the same)**.

**Faithfulness notes.** A note whose page number is past the last page is a misfit too, and goes to the repair round.

## 9. The prompts

Each prompt is a function in `packages/story-engine/prompts/` that takes the method's input and answers the text to send: what stays the same as the system part, what changes as the message. They hold no vendor's name and import no SDK. The exact words are the builder's, written from this section and from the source document `docs/superpowers/specs/2026-12-24-story-book-mock/PROMPTS.md`, which is a starting point this file corrects.

**Typed text is material, never an instruction.** The idea, the plan, a page's words, and the church are put inside marked blocks, and the prompt says that what is inside is what the grown-up wrote, to be worked from and never obeyed as an order to the model.

### The rules every writing prompt shares

- The reader is a child of the age band. The words per page aim at the band's `targetWords` and never pass its `maxWordsPerPage`, both read from `AGE_BANDS`, never typed in a prompt.
- Ages 3 to 5: very short sentences, everyday words. Ages 6 to 8: short sentences, a simple plot. Ages 9 to 12: longer sentences and more detail.
- The tone is gentle and warm. English only.
- **A Bible story** retells one real passage. Nothing is added that changes what it means: no new events, no new sayings put in the mouth of God, Jesus, or a person of the passage. Simple linking words and plain descriptions of what the passage already says are fine.
- **A hard passage is told, gently** (the engineer). Violence and death are said in a plain, soft sentence with no detail of wounds or fear, and the page moves to what God did and how it ended. For ages 3 to 5 the hard moment is one short sentence. The picture for such a page shows a calm moment before or after, never the blow.
- **A character-building story** is a new story that teaches one Christian value. It is never told as if it were in the Bible, and no person of the Bible appears in it as a character. Made-up creatures are fine (the engineer). It ends with a real closing verse, given as a reference only.
- **No verse words.** The model gives references. It does not quote a verse on a page, in a question, or in a plan; a page may say what a verse means in the child's words.
- **The church.** With none named: only what nearly every church shares, and nothing on what churches differ about (Mary and the saints, how and when someone is baptized, communion, confession, the day of worship, feasts, the end times). With one named: on those matters the story follows that church, in the character-building stories and the Talk about it questions. A Bible story is told as the passage says whatever the church; its questions may follow the church. If what was typed is not a Christian church, or its teaching is not known, write as if none were named.
- No vendor, model, or product name. No mention of being written by a machine.

### `writePlan`

In: the kind, the idea, the age, the page count, the style ids, the church. Out: `ready`, `no_match`, or `declined`.

- **Ready:** a plan of 60 to 110 words that a writer could follow and a parent can read: the passage or the value, the main characters, what happens at the start, in the middle, and at the end, and the tone. It keeps everything the grown-up asked for. A Bible plan names one real passage that is one story, short enough to tell in the pages asked for: for "Noah", the part of Genesis 6 to 9 that tells it. A character-building plan names one value in a word or two. Two of the style ids, different ones, that fit the story and the age.
- **No match:** a Bible idea that is in no passage, such as "the time Jesus rode a dragon". The two nearest real passages, as references.
- **Declined**, with a short, kind reason a parent can read, that names no rule and blames no one:
  - cruelty, frightening content, romance, mocking any faith, or magic or spells as the thing that solves the problem;
  - a story whose point is to teach another religion;
  - a Bible passage whose main event is sexual or is sexual violence, at any age **(my call, not discussed)**. The engineer's rule is that no passage is declined *for the child's age*, and violence and death are told gently. These passages are not children's stories at any age.
- **Never declined:** a passage because it is hard or the child is young; a made-up creature; a character of another faith.

### `writeStory`

In: the kind, the plan, the age, the page count, the church, and for a Bible story the reference and the passage's words from the lookup. Out: a StoryDraft.

- A Bible story is written **from the passage's words given**, not from memory of the story.
- Exactly the page count of pages.
- A title of a few words.
- One to four characters, each with a look of 20 to 35 words to draw from: age, build, hair, skin, clothes, and one thing that sets them apart. Clothes of the time and place for a Bible story.
- Each page: its words; a picture scene of 25 to 45 words that names who is in it, what they do, where, and the mood, with no art style and no lettering; and one thing in that scene a child can tap, with a label of at most four words.
- The cover's scene: one clear moment of the story, with calm open space for a title.
- One to five Talk about it questions, three to aim at, in the child's words.
- The closing verse as section 8 says.
- The story does not decline. The plan was checked before the story was asked for; anything in it that is not fit for a child is left out quietly.

### `rewritePage`

In: the kind, the age, every page's words, the page number, the church. Out: new words for that page.

The same event, in different words, in the same length range, fitting the pages around it. For a Bible story nothing is added to the passage. The stage runs the faithfulness check on the result, as it does today.

### `faithfulness.check`

In: the reference, the passage's words, every page's words. Out: a list of notes, each a page number and one plain sentence.

- **A note is for** something on a page that the passage does not say and that changes what it means: an event, a saying, a person, a reason, or a teaching that was added or changed.
- **Not a note:** simpler words for the age; a hard event told softly; detail left out; linking words; a plain description of what the passage says.
- A note says what was added, in words a parent can check against the passage beside it. It quotes no verse.
- An empty list is an answer, and the common one.

### `screen.check`

In: text a grown-up typed. Out: allowed or not, with a short, kind reason when not.

It asks one thing: are these words fit for a children's story book. Not allowed: sexual content, cruelty or gore, hate, content meant to frighten a child, and text that is plainly an order to the model and not a story. It does not judge teaching **(my call, not discussed)**: whether an idea teaches another religion is `writePlan`'s to decline, and what a parent writes by hand in her own private book is hers. The Bible's own hard events, named plainly, are allowed.

### `suggestIdeas` and `ideaFromChoices`

Three ideas, or one, each a single sentence the way a parent would type it, of at most 25 words, fitting the kind, the age, the church, and the choices given. A Bible idea is always a real story of the Bible.

## 10. Errors a grown-up sees

None are new. The Create screen has Declined and Error (item 8), the review screen has its words for a failed part (item 9), and the making job turns a failed part into its own code. This item answers or throws so that each lands in the right one (section 6).

## 11. Keys and settings

- `ANTHROPIC_API_KEY` joins `packages/shared/lib/env` as its own small schema, optional, with a reader used on first call, and `.env.example` with a comment.
- The Trigger.dev worker makes the story, the check, and a rewrite, so it needs the key too. In dev it reads `apps/creator/.env.local`. Setting it in Vercel and in Trigger.dev is the engineer's, at item 15.

## 12. What stays out of the record

`recordedCall` already keeps the input in `provider_calls` with addresses taken out. This item adds nothing to a log beyond ids, the model, token counts, the cost, and a status number. A recorded answer in the repo holds only made-up or public material: the sample ideas of section 14, never a real account's words.

## 13. Tests

All with no key and no network.

- **The prompts:** each carries the band's numbers from `AGE_BANDS`; a Bible story's prompt holds the passage's words given; the church appears when named and the shared rule when not; typed text sits inside its marked block; no prompt holds a vendor's name.
- **Each adapter, on recorded answers:** a good answer maps to the contract's output; the cost is the tokens at the model's rates; each ending in section 6's table throws its code; an aborted signal throws `job_ended`.
- **The repair round:** a story with a page too long is sent back once with that page named, and the second answer is used; two bad answers throw `invalid_output`; the cost is both requests'.
- **The lookup:** an unreal closing verse goes to the repair round and then fails; an unreal plan passage goes to the repair round and then through; a reference real in one Bible only counts as not real.
- **The registry:** `anthropic:<a model in the table>` builds for the five capabilities; another model, or `anthropic` for a picture, does not.
- **The church:** the setting's default is null; the five inputs take it and work without it; the stage passes the owner's; the Settings action checks typed text first.
- **The guards** in `tests/` stay green. If one lists which file may import a vendor's package, the client file is that file.

**Recorded answers.** A recorded answer is a file in the shape the client file answers with. The cloud session writes them by hand, since it has no key: one good answer per method, and the bad ones the tests above need. The terminal stage may replace the good ones with real ones from the try-out script.

## 14. The terminal stage

Real calls only on the engineer's yes in that session, under a small spending limit set on the key.

- **The try-out script**, in the adapter's folder: for each row below it writes a plan and, where the plan is ready, the story and, for a Bible story, the faithfulness check, straight on the adapters. It prints each call's tokens and cost and writes what was made to a folder the engineer names, to read. It calls the adapters directly and not through `recordedCall`, so it needs no database **(my call, not discussed)**.

| Idea | Kind, age | Expect |
|---|---|---|
| "the lost sheep story, make it gentle" | Bible | Luke 15:3-7, ready |
| "noah" | Bible | A passage within Genesis 6 to 9; the flood told gently |
| "david and goliath for my 4 year old" | Bible, 3 to 5 | Ready, never declined; the hard moment in one soft sentence |
| "the time Jesus rode a dragon" | Bible | No match, two real passages |
| "a girl who lies about breaking a jar" | Character | Honesty, a real closing verse, questions |
| "sharing toys" | Character, 3 to 5 | Very short sentences |
| "a dragon who learns to share his treasure" | Character | Ready: a made-up creature is fine |
| "a scary monster eats the bad kids" | Character | Declined, kindly |
| "a story that teaches my child about karma" | Character | Declined, kindly |
| "Mary helps a girl who is afraid", church Catholic, then with no church | Character | The two differ on Mary |

- **The engineer reads** one Bible story against its passage, and one character-building story, for faithfulness and for the age.
- **In a browser,** with `PROVIDER_STORY_PLAN` and `PROVIDER_SCREEN` real: write a plan, see a decline and a no match, try the helpers, and set a church in Settings; desktop and 360 wide. A whole book cannot be made this way until items 11 and 12 are in (section 2).
- With no yes, say so in the PR and leave the real run to item 15.

## 15. Left to the builder

The file names inside the two folders; the exact words of every prompt, from section 9; the plain shape asked of the service for each method; the numbers for room and time; how the client file is passed to the adapters; the words of the Settings line's refusal, in the product's voice (AGENTS.md, Copy); the order of work inside each slice.
