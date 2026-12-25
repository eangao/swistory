# The Bible Lookup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `@swistory/story-engine/bible` turns a written Bible reference into the exact words of the World English Bible or the King James Version, and refuses anything that is not real, with a reason.

**Architecture:** A script (`bible/make/`) reads the two committed USFM zips and writes one JSON file per book per translation, plus one small file with the verse counts and the absent verses. A pure parser (`parse-reference.ts`) reads a reference with only the book list. `look-up.ts` checks it against the counts, then loads only the books it needs through a table of literal `import()` calls.

**Tech Stack:** TypeScript 6 strict, Node 24 (`node:zlib` in the script only), Vitest 4. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-25-bible-lookup-design.md`

## Global Constraints

- Change only `packages/story-engine/bible/` and item 5's own lines in `packages/story-engine/AGENTS.md`. Never `apps/creator`, `packages/ui`, `packages/story-engine/contract`, or any `package.json`. If a root guard, lint, or typecheck stumbles, the fix goes inside `bible/`.
- Never download a Bible. **Never type, complete, or correct verse text from memory, in data, code, or a test.** Hand-written verses in tests are copied from the source zips' text and read against them.
- Change no word and no punctuation of either Bible.
- No migration, no environment value, no new dependency.
- A bad reference is always an answer, never a throw. A throw means the code or its data is broken.
- No near guess: `Luke 15:3-90` is refused, never cut. No answer says or hints that an extra book is made up.
- No Bible text may load by importing the module. `parseReference` and `findOtherVersion` need no Bible text and no Node API (they can run in a browser).
- TypeScript strict with `noUncheckedIndexedAccess` and `verbatimModuleSyntax`; double quotes, semicolons, extensionless relative imports as in the neighbouring folders. Tests sit next to their source as `*.test.ts`; Vitest globals are on. Comments are short, in plain English, and say why.
- Git ignores any folder named `build`, `dist`, or `out`. Do not use those names.
- Node: `export PATH=/opt/node24/bin:$PATH`. Run one file with `npx vitest run <path>`. For the full checks run `npm run lint`, `npm run typecheck`, and `npm run test` side by side in one command, not one after another.
- Commits: conventional, scope `bible-lookup`, author already set in git config. End each message with the two attribution lines:
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_013uL6Bww7H5zER3jsm6jgva`. Never push, never touch `dev` or `main`.

## Review Focus

1. A model writes odd white space (a no-break space, a line break, spaces round the dash): it reads as the plain form (Task 2).
2. Very long or hostile text in `parseReference` or `findOtherVersion` (the idea box): answers in linear time, never hangs or throws (Task 2).
3. Huge or zero numbers (`Luke 0:1`, `Luke 15:0`, `Luke 15:1000`, a 30 digit number): a refusal, never `1e+30` in a tidy form (Tasks 2 and 3).
4. A list of whole books that would load a whole Bible (`Genesis; Exodus; ...`): stops loading as soon as it is too long (Task 3).
5. A passage whose first part is absent (`Acts 8:37; Luke 2:1` in the WEB): no leading blank line in `text` (Task 3).

## Calls made by the builder

Where the design left something open. Each is **(my call)**.

1. Book files are JSON: an array of chapters, each an array of verse texts, verse n at index n-1, `""` for a number with no words. JSON is not linted, is cheap to typecheck, and every bundler here splits it.
2. Imports are 132 literal `import("./web/GEN.json")` lines in a file the script writes, not a template path: each bundler reads template paths differently.
3. The script refuses a USFM mark it does not know, and a verse number out of order, so a new source cannot slip through quietly.
4. Verses in a comma list must go up without repeating, or the reference is `unreadable`. Passages between semicolons may be in any order.
5. Pieces that touch by their numbers alone become one run: `Proverbs 3:5, 6` is `Proverbs 3:5-6`, `Genesis 37; 38` is `Genesis 37-38`.
6. Refused as `unreadable`: a comma then a new chapter (`Luke 15:3-7, 16:1`), a comma after whole chapters or after a range across chapters, `Genesis 6-9:17`, `John 3.16`.
7. A short form that could be two books, and a numbered book with no number (`Corinthians 13`), is `unreadable`, not `no_such_book`. `Phil` is Philippians, its usual meaning.
8. `Psalm` for one psalm, `Psalms` for a range of psalms or the whole book. `verses[].book` is always `Psalms`.
9. 1 Enoch, Jubilees, and 3 and 4 Esdras also answer `not_in_our_bibles`: they are in some Orthodox Bibles or Catholic appendices.
10. When one end of a range is in an extra part and the other is nowhere (`Daniel 12-15`), the made-up end decides: `no_such_chapter`.
11. A closing verse is counted by the verses asked for, absent ones included.
12. At the end of a reference a version's name counts in any case. In other text a short name must be in capitals, and `NET`, `AMP`, and `MSG`, everyday words in capitals, are found only at the end of a reference.
13. `findOtherVersion` answers the first version named in the text.

---

### Task 1: The text, made from the two source zips

**Files (all under `packages/story-engine/bible/`):**
- Create: `make/read-zip.ts`, `make/read-usfm.ts`, `make/make-text.ts`, `make/write-text.ts`
- Create: `books.ts` (ids and names only; Task 2 adds the short forms)
- Create, by running the script: `text/web/<ID>.json`, `text/kjv/<ID>.json` (66 each), `text/verse-counts.json`, `text/load.ts`
- Create: `LICENCES.md`
- Test: `make/read-zip.test.ts`, `make/read-usfm.test.ts`, `make/make-text.test.ts`

**Interfaces, produced:**

```ts
// books.ts
export type BookId = "GEN" | ... | "REV";              // derived from BOOKS (as const satisfies)
export type BibleBook = { id: BookId; name: string; oneChapter?: true };
export const BOOKS: readonly BibleBook[];               // the 66, in Bible order; "Psalms", "Song of Solomon", "1 Samuel"
// oneChapter: Obadiah, Philemon, 2 John, 3 John, Jude

// make/read-zip.ts
export function readZip(zip: Uint8Array): Map<string, Uint8Array>;   // name -> bytes; checks each CRC-32; throws on anything it cannot read
// make/read-usfm.ts
export function readUsfm(usfm: string): { id: string; chapters: string[][] };
// make/make-text.ts   pure: bytes in, file contents out
export const SOURCES: Record<Translation, { zip: string; sha256: string }>;
export function makeText(zips: Record<Translation, Uint8Array>): Map<string, string>; // path under text/ -> content, LF line ends

// text/verse-counts.json
{ "chapters": { "GEN": [31, 25, ...] },                 // verse numbers per chapter, the longer of the two Bibles
  "absent": { "web": { "LUK": { "17": [36] }, ... }, "kjv": { "ROM": { "14": [24, 25, 26] } } } }

// text/load.ts, written by the script
export const loadBook: Record<Translation, Record<BookId, () => Promise<{ default: string[][] }>>>;
//   web: { GEN: () => import("./web/GEN.json"), ... }
```

`Translation` is `import type { Translation } from "../contract"` (never a value import: the contract brings Zod).

- [ ] **Step 1: Write the failing tests.** `read-zip.test.ts`: both committed zips open; the WEB has 72 entries and the KJV 70; a zip with one flipped data byte throws; bytes that are not a zip throw. `read-usfm.test.ts`, on small USFM made of plain words that are **not** Bible text (`red hen` and the like), one test for each rule in the design's section 6:

| In | Out |
|---|---|
| `\v 1 \w red\|strong="H1"\w* \+w hen\|strong="H2"\+w*, sat` | `red hen, sat` |
| `the \nd Red\nd*, hen` | `the Red, hen` |
| a `\f + \fr 1:1 \ft note \+wh x\+wh*\f*` and a `\x ... \x*` inside a verse | gone, nothing in their place |
| lines starting `\d`, `\s1`, `\sp`, `\ms1`, `\cl`, `\qa` between verses, with `\w` marks and `\tl` inside | gone whole |
| `¶ The hen` and `\add [but] he\add*` | `The hen`, `but he` |
| a verse over `\q1`, `\q2`, `\b`, `\p` lines with trailing spaces | joined by single spaces |
| U+00A0 between two closing quotes | kept |
| `\v 2` with only a footnote | `""` |
| an unknown mark `\zz`, a verse number out of order, a chapter out of order, words in a chapter before its first verse | throws, naming the place |

`make-text.test.ts`: the zips' SHA-256 are the two in the design's section 5; the made files equal the committed files by content, not line ends (`\r\n` to `\n`), with none missing and none extra in `text/`; the counts are 31,103 (WEB) and 31,102 (KJV) verse numbers, 66 books, 1,189 chapters each; no `\`, `|`, `¶`, `[`, `]`, double space, or leading or trailing space in any verse; no white space before `, . ; : ? ! ’ ”` except exactly three U+00A0 in the WEB (John 5:11, Acts 20:35, Acts 22:21); the verses with a number and no words are exactly Luke 17:36, Acts 8:37, Acts 15:34, Acts 24:7, Romans 16:25 in the WEB and none in the KJV; the absent verses are exactly the seven and the three in section 6; `Selah` and `LORD` are still there. If the source itself has a real exception to one of these rules, do not bend the text: report it.
  Hand-written verses, for **each** translation: Genesis 1:1, Psalm 3:1, Psalm 23:1, Luke 15:4, John 3:16, 1 John 2:23, 3 John 1:14. Copy each by unzipping the source to the scratch folder, reading the raw USFM line, and taking the marks off by eye, not by running the script; then read it against the USFM again. Say in the report that this was done, with the raw line for each.
- [ ] **Step 2: Run them.** `npx vitest run packages/story-engine/bible`. Expected: FAIL, modules missing.
- [ ] **Step 3: Write `books.ts` and `make/`.** The zip reader walks the central directory and uses `inflateRawSync` and `crc32` from `node:zlib`. The USFM reader first removes footnotes and cross references from the whole text, then works line by line; it collapses `[ \t\r\n]+` only, never `\s`, which would lose U+00A0. `FRT` and `GLO` are skipped by id. `makeText` throws unless each translation gives exactly the 66 ids. JSON puts one verse on a line, so that a later change reads well in a diff. `write-text.ts` reads the zips, checks the fingerprints, writes the files, and is the only one that touches the disk; its first comment gives the command: `npx tsx packages/story-engine/bible/make/write-text.ts`.
- [ ] **Step 4: Run the script, then the tests.** Expected: PASS. Run the script twice: `git status` shows no difference the second time.
- [ ] **Step 5: Write `LICENCES.md`.** For each Bible: its name, the eBible.org source address (`https://eBible.org/web/` is in the WEB's page; for the KJV give `https://ebible.org/eng-kjv2006/`), downloaded 2026-12-25, its date, its file and SHA-256, and the plain words of its `copr.htm` (tags off, words unchanged, quoted). Add what we take out (notes, headings, formatting marks, the KJV's paragraph signs, and one pair of square brackets in 1 John 2:23), that "World English Bible" is a trademark for the text unchanged, the open UK question for the KJV, and that this is our reading and not legal advice.
- [ ] **Step 6: Run lint, typecheck, and test side by side** and note the seconds each takes (before this item: 8, 14, 15). Expected: all pass. If the typecheck grew by more than 10 seconds, report it.
- [ ] **Step 7: Commit** in two: the script with its tests and the licences, and the data (`feat(bible-lookup): ...`).

### Task 2: Reading a reference

**Files (under `packages/story-engine/bible/`):**
- Modify: `books.ts`
- Create: `versions.ts`, `parse-reference.ts`
- Test: `versions.test.ts`, `parse-reference.test.ts`

**Interfaces:**
- Consumes: `BOOKS`, `BookId`, `BibleBook` from Task 1.
- Produces:

```ts
// books.ts
export type FoundBook = { kind: "ours"; book: BibleBook } | { kind: "extra" } | { kind: "unclear" } | { kind: "unknown" };
export function findBook(written: string): FoundBook;      // any case, spaces already single
export function bookById(id: BookId): BibleBook;

// versions.ts
export function findOtherVersion(text: string): string | null;
export function takeVersionOff(reference: string): { rest: string; otherVersion: string | null };

// parse-reference.ts
/** One unbroken run. No chapter: the whole book. No verse: whole chapters. Both ends always have the same shape. */
export type Passage = { book: BookId; from: Place | null; to: Place | null };
export type Place = { chapter: number; verse: number | null };
export type ParseReason = "unreadable" | "no_such_book" | "not_in_our_bibles" | "too_long";
export type ParsedReference =
  | { readable: true; reference: string; passages: Passage[]; otherVersion: string | null }
  | { readable: false; reason: ParseReason; otherVersion: string | null };
export function parseReference(reference: string): ParsedReference;
export function verseName(book: BookId, chapter: number, verse: number): string;  // "Acts 8:37", "Jude 3", "Psalm 23:1"
```

It does not know how many chapters or verses a book has: `Luke 99:1`, `Psalm 151`, and `Daniel 13` read as passages, and the lookup answers them.

- [ ] **Step 1: Write the failing tests** for `parseReference` (tidy form after the arrow):

| Written | Tidy |
|---|---|
| `Luke 15:3-7`, `luke  15 : 3 – 7`, `Lk 15:3-7`, `LUKE\u00a015:3-7`, `Luke\n15:3-7` | `Luke 15:3-7` |
| `John 3:16`, `Jn 3:16`, `Psalm 23`, `Genesis 6-9`, `Jonah`, `Genesis 6:9-9:17` | the full form |
| `Luke 15:3-7, 11-32` and `Luke 15:3-7; 15:11-32` | `Luke 15:3-7, 11-32`, two passages |
| `Luke 15:11-32; 15:3-7` | itself: a comma list goes up |
| `Luke 2:1-20; Matthew 2:1-12`, `Genesis 37; 39-45` | itself |
| `Proverbs 3:5, 6` ; `Genesis 37; 38` ; `Genesis 6:9-6:12` ; `Luke 15:3-3` ; `Genesis 6-6` | `Proverbs 3:5-6` ; `Genesis 37-38` ; `Genesis 6:9-12` ; `Luke 15:3` ; `Genesis 6` |
| `Jude 3`, `Jude 1:3`, `Jude 1:3-5`, `Jude`, `Jude 3, 5`, `Jude 3; 5`, `Philemon 1:6` | `Jude 3`, `Jude 3`, `Jude 3-5`, `Jude`, `Jude 3, 5`, `Jude 3, 5`, `Philemon 6` |
| `Jude 3; Jude`, `Jude; Jude 3` | read back as themselves (the second may drop the second name) |
| `Psalms 23:1`, `Ps 23`, `Psalm 1-3`, `Psalms`, `Psalm` | `Psalm 23:1`, `Psalm 23`, `Psalms 1-3`, `Psalms`, `Psalms` |
| `1 Sam 17`, `I Samuel 17`, `1st Samuel 17`, `First Samuel 17`, `1Sam 17`, `Gen. 1:1` | `1 Samuel 17`, `Genesis 1:1` |
| `Song of Songs 2:1`, `Rev 3:20` | `Song of Solomon 2:1`, `Revelation 3:20` |
| `1 John 2; 3 John`, `Genesis 37; 1 John 4` | the number belongs to the book |
| `John 3:16 (NIV)`, `John 3:16 NIV`, `john 3:16 niv`, `John 3:16 (New International Version)` | `John 3:16`, `otherVersion: "NIV"` |
| `John 3:16 KJV`, `John 3:16 (WEB)`, `John 3:16 (King James Version)` | `John 3:16`, `otherVersion: null` |

  Refused: `unreadable` for `""`, spaces, `the lost sheep`, `Luke 15:7-3`, `Genesis 9-6`, `Genesis 9:17-6:9`, `Luke 15:3a`, `Luke 15:3ff`, `Luke 15:`, `Luke 15:3-`, `Luke 15:3;`, `15:3`, `John 3.16`, `Luke 15:11, 3`, `Luke 15:3-7, 5-9`, `Luke 15:3-7, 16:1`, `Genesis 37, 39`, `Genesis 6-9:17`, `Genesis 6:9-9:17, 20`, `Jud 3`, `Corinthians 13`, `John 3:16 (XYZ)`, and `Luke ` with a 30 digit chapter; `no_such_book` for `Dragons 3:1` and `Dragons 3:1 NIV` (`otherVersion: "NIV"`); `not_in_our_bibles` for every extra name in the design's section 8, with and without a chapter and verse, and the names of call 9; `too_long` for `Luke 1:1, 3, 5, ...` whose tidy form passes 120 characters, while a long way of writing a short tidy form is accepted.
  A test that every book's name and every short form finds its own book and that no form belongs to two books. A test that a tidy form reads back as itself for each row above. A test that 200,000 characters of `a`, of `1 `, of `Luke 15:3, `, and of spaces each answer in under a second, for both `parseReference` and `findOtherVersion`.
  `findOtherVersion`: finds `NIV` in "Use the NIV for this", "NIV." and "(NIV)"; `NKJV` as `NKJV`; full names in any case, "the new king james version" as `NKJV`, "Revised Standard Version" as `RSV` and "New Revised Standard Version" as `NRSV`; null for `KJV`, `WEB`, "King James Version", "World English Bible", `niv`, `NIVEA`, "the message of the story", "A NET full of fish", and `""`; the first of two; each short name in the design's section 8 list.
- [ ] **Step 2: Run them.** Expected: FAIL, modules missing.
- [ ] **Step 3: Write the code.**
  - `books.ts`: each book gets its usual short forms (at least the SBL and the common three letter ones; `Ps`, `Psa`, `Pss`; `Song`, `SoS`; `Phil`, `Phlm`; `Mt`, `Mk`, `Lk`, `Jn`). A numbered book is written once without its number, and `findBook` reads `1`, `I`, `1st`, or `First` (and 2, 3, 4) in front, with the space optional after a digit. One full stop after a short form is allowed. `unclear` holds forms that could be two books (`Jud`, `Ju`, `Jo`, `Ma`, `Ph`, `Ez`, `Ha`, `Ze`, ...) and the numbered names with no number (not `John`). `extra` holds the design's names and their usual spellings and short forms, including `Ecclus`, the additions to Daniel and Esther by name, and the Song of the Three.
  - `versions.ts`: one table of `{ short, names }`, with a flag for those found only at the end of a reference, and WEB and KJV in it so they are recognised and answered with null. In a longer name the longest match wins, so `New King James Version` is not `King James Version`.
  - `parse-reference.ts`: tidy white space, take the version off, split on `;`, read a book name then `chapter`, `chapter-chapter`, `chapter:verse`, `chapter:verse-verse`, `chapter:verse-chapter:verse`, then comma parts. In a one chapter book a number alone is a verse, and a range of numbers alone is a range of verses. Numbers have at most 6 digits. Merge touching runs, write the tidy form, then check 120 (`MAX_CHARACTERS.reference` has the value; importing it brings Zod, so write 120 here and hold the two equal in a test).
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Run lint, typecheck, and test side by side,** then commit `feat(bible-lookup): read a reference as a person or a model writes it`.

### Task 3: The lookup

**Files:**
- Create: `packages/story-engine/bible/look-up.ts`, `packages/story-engine/bible/index.ts`
- Modify: `packages/story-engine/AGENTS.md`
- Test: `packages/story-engine/bible/look-up.test.ts`, `packages/story-engine/bible/every-verse.test.ts`, `packages/story-engine/bible/loading.test.ts`

**Interfaces:**
- Consumes: Task 1's `loadBook` and `verse-counts.json`; Task 2's `parseReference`, `Passage`, `verseName`, `bookById`.
- Produces, exported from `index.ts` with `parseReference`, `findOtherVersion`, and the types `ParsedReference`, `PassageAnswer`, `Reason`:

```ts
export function lookUpPassage(reference: string, translation: Translation): Promise<PassageAnswer>;
export function lookUpClosingVerse(reference: string, translation: Translation): Promise<PassageAnswer>;
```

`PassageAnswer` and `Reason` are exactly as in the design's section 8.

- [ ] **Step 1: Write the failing tests.** `look-up.test.ts`, both translations where it matters:
  - Resolve in both: `Luke 15:3-7`, `Genesis 6-9`, `1 Samuel 17`, `Ephesians 4:25`, `Mark 4:35-41`, `Matthew 21:1-11`, `Psalm 23:1`, and the references read from the sample drafts in `sample/book` (the shepherd and the honesty story).
  - `text`: verses joined with one space, passages with a blank line (`Luke 15:3-7, 11-32`), no verse numbers. Expected words are built from the committed JSON, never typed.
  - `no_such_chapter`: `Luke 30`, `Luke 0:1`, `Psalm 152`, `Daniel 15`, `Daniel 12-15`, `Esther 17`, `Jude 2:1`. `no_such_verse`: `Luke 15:90`, `Luke 15:3-90`, `Luke 15:0`, `Luke 15:1000`, `Luke 15:90-16:3`, `Daniel 3:101`, `Romans 14:27`, `Romans 16:28`.
  - `not_in_our_bibles`: `Tobit 4:15`, `Psalm 151`, `Psalm 151:1`, `Psalms 150-151`, `Daniel 3:31`, `Daniel 3:1-100`, `Daniel 13`, `Daniel 14:5`, `Daniel 12-13`, `Esther 10:4`, `Esther 10:3-5`, `Esther 11`, `Esther 16:24`. `Daniel 3:1-30` and `Esther 10` are found.
  - `absent_here`: in the WEB each of the seven verses alone, and `Romans 16:25-27`; in the KJV `Romans 14:24-26`. Each is found in the other Bible. `Acts 8:26-40` in the WEB is found with `absent: ["Acts 8:37"]` and one unbroken `text`; `Romans 14` in the KJV lists its three; `Acts 8:37; Luke 2:1` in the WEB starts with the words of Luke 2:1.
  - `too_long`: `Genesis 37-50`, `Psalms`, a tidy form over 120. `Genesis 37; 39-45` is found. The longest answer (search the whole books, and `Genesis 37; 39-45`) goes through the contract's own input schema for `writeStory` or the faithfulness check (`CAPABILITY_METHODS`). Fifty whole books load only the first few.
  - `not_a_closing_verse`: `Luke 15:3-7`, `Proverbs 3:5, 7`, `Psalm 23`, `Genesis`. Found: `Proverbs 3:5-6`, `Proverbs 3:5, 6`, `John 3:16-18`, `Luke 1:80-2:2`, `Psalm 117` (two verses). `Luke 15:90` is still `no_such_verse`; `Acts 8:36-39` in the WEB is `not_a_closing_verse`.
  - `otherVersion`: `John 3:16 (NIV)` found with `"NIV"`; `Luke 30 NIV` refused with `"NIV"`; KJV asked of the WEB says null and `translation` is `web`.
  - A translation that is neither is a throw.
  `every-verse.test.ts`: for both Bibles, every verse with words resolves from `verseName(...)` to its own words from the JSON with `reference` equal to that name, and `parseReference` of it reads back the same; and every whole chapter and whole book name reads back. Collect the failures and expect `[]`, one `expect` for each Bible, so it stays fast (under about 10 seconds).
  `loading.test.ts`: `vi.doMock` each of the 132 JSON files with a factory that notes its name and returns the real one; importing `./index` notes nothing, `parseReference` and `findOtherVersion` note nothing, a refused reference notes nothing, `Luke 15:3-7` in the WEB notes only `web/LUK`. And a check on the source: only `text/load.ts` names a file in `text/web` or `text/kjv`, no shipped file outside `make/` imports `node:`, and none imports the contract except as a type.
- [ ] **Step 2: Run them.** Expected: FAIL, modules missing.
- [ ] **Step 3: Write `look-up.ts`.** Order of the checks: parse; each passage in turn against the counts (each end is `ours`, `extra`, or nowhere, and nowhere wins over extra); the closing verse rule; absent; then load, one book at a time, stopping once `text` is over 50,000 characters. The extra parts are one small table: Psalm 151; Daniel 3:31-100, 13, 14; Esther 10:4 and after, 11 to 16. Counts come from `verse-counts.json`, so nothing is refused only because one Bible numbers a verse and the other does not.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: `packages/story-engine/AGENTS.md`:** the `bible/` row of the table, a convention line or two (how to ask, `found: false` is an answer, `absent`, do not edit `text/` by hand), a gotcha for `text/` and `make/` if one is needed, and the script's command. The overview's "later ... the Bible lookup" becomes present. Nothing else.
- [ ] **Step 6: Run lint, typecheck, test, and build side by side,** then commit `feat(bible-lookup): the lookup, and only the books it needs`.

### After the tasks

The controller runs the final review, tries the module in a real bundler outside the repo's tracked files, writes `docs/superpowers/plans/2026-12-25-bible-lookup-handoff.md`, runs every check again, and pushes `feat/bible-lookup`. The changelog line and the roadmap row belong to the terminal stage.
