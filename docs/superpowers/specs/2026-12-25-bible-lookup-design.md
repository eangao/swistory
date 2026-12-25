# The Bible lookup

Roadmap item 5. Written 2026-12-25 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent. Everything else was decided by the engineer in the brainstorm of 2026-12-25, or comes from the direction design (`2026-12-24-new-direction-design.md`), the roadmap, or item 2's design (`2026-12-24-book-contract-design.md`).

## 1. Why

A Bible verse shown to a child with wrong words is a failure even if everything else works. A model can misquote a verse or make up a reference. So the words always come from a real Bible kept in this repo, and a model only ever names a reference.

Three places use it:

- **Read mode's end page** takes the closing verse's words as text (`closingVerseText`).
- **Item 8 (Create)** checks that a reference is real, both the plan's and the two nearest ones offered for "no matching passage".
- **Item 10 (real words)** gives the passage's text to the story writer and to the faithfulness check.

## 2. Goals, non-goals, anti-goals

**Goals**

- Every real reference in the 66 books gives its exact words, in the World English Bible (WEB) or the King James Version (KJV).
- A made-up reference is refused, with a reason a screen can explain.
- It works with no network, no key, and no database.
- Creators are told which Bibles swiStories uses, and why they cannot choose another (section 9).

**Non-goals**

- Searching the Bible by word or topic, or suggesting a verse for a value. The story model names the reference.
- Deciding whether a passage suits the story or the age. The lookup proves a passage is real, not that it is the right one. The faithfulness check and the grown-up cover that.
- Verse words pasted by a creator, or any translation but these two.
- Footnotes, cross references, section headings, psalm titles, and the names of who is speaking in the Song of Solomon.
- Any screen. This item is code and data only.

**Anti-goals** (a failure even if it works)

- Words that differ from the source, or words from one translation labelled as the other.
- A near guess. "Luke 15:3-90" is refused, never quietly cut to the end of the chapter.
- An answer that says or hints that Tobit or another extra book is made up.

## 3. Decided by the engineer

- **The 66 books only**, in both translations. The extra books in Catholic Bibles are not included. Asked for one, the lookup answers that it is not in the Bibles swiStories uses.
- **One generated file per Bible book**, committed, and loaded only when needed.
- **The two source zips are committed** with the code, so that the cloud session builds from the exact files checked for this design.
- **Pasted words from another version** may be used as an idea, never shown as the Bible verse, and creators are told so.

## 4. Approaches

1. **One generated file per Bible book, in the repo (picked by the engineer).** Opens only the book asked for, and ships with the code. The cost is about 9 MB of text that rarely changes.
2. **Text files read from disk.** Each app needs extra deployment settings to carry them, in folders other items own; forgetting one breaks verses only on the live site.
3. **Database tables.** Needs a migration, a loading step for dev and prod, and a database that cloud sessions do not have.

An online Bible service was ruled out: verses would depend on someone else's site and terms.

## 5. The source and its licence

Both from eBible.org, downloaded 2026-12-25 on the engineer's yes, and committed in `packages/story-engine/bible/source/`:

| File | Bible | SHA-256 |
|---|---|---|
| `engwebp_usfm.zip` | World English Bible (Updated), 66 books, dated 2026-12-24 | `0f08bed55ed9806c0f49390f824f5b6a05ce9b3de9546c39a190e7fd406b4a10` |
| `eng-kjv2006_usfm.zip` | King James Version, the 1769 text, 66 books, dated 2026-11-15 | `78f16ccdd16a03866285e103a0bb147480efaab6466d345e6de26a6cf0486d92` |

eBible.org rebuilds its downloads often, so a fresh download will not match these. The build uses the committed files and never downloads.

- **WEB** is in the public domain and free for any use. "World English Bible" is a trademark: the name may be used only for the text unchanged. We take out notes, headings, and formatting marks, and change no word and no punctuation. This is our reading of the terms, not legal advice.
- **KJV** is in the public domain except in the United Kingdom, where eBible.org's licence page says that printing it, or importing printed copies, needs permission. We found nothing clear about apps and websites.
- Each zip holds its own licence page, `copr.htm`. The item puts the plain words of both in `packages/story-engine/bible/LICENCES.md`, with the source address, the date, and the fingerprint.

**Before selling in the UK (for the engineer, item 15):** settle whether KJV verses may be sold there in a book or a PDF.

## 6. The text

A script in `bible/` reads the two zips and writes one file per book per translation. It runs by hand and its output is committed. It adds no dependency to any `package.json`.

The source is USFM, a text format with backslash marks. These rules were tried on every verse of both files, and left no stray mark and no space before punctuation:

- Skip the WEB zip's preface and glossary (`FRT`, `GLO`). 66 books are left.
- Remove whole footnotes (`\f ... \f*`) and cross references (`\x ... \x*`).
- In `\w word|strong="..."\w*`, keep the word and drop from the bar on.
- Drop whole lines that start with `\d`, `\s1`, `\sp`, `\ms1`, `\cl`, or `\qa`: psalm titles, headings, speakers. No verse starts on such a line.
- Remove a closing mark (`\nd*`) and leave nothing in its place; remove an opening mark with the one space after it. Putting a space there breaks "LORD," into "LORD ,".
- Remove the KJV's paragraph signs (`¶`), and the square brackets around "but" in 1 John 2:23, keeping the word **(my call)**. They are print marks, like italics.
- Join what is left with single spaces. Keep "Selah", the curly quotes, and "LORD" in capitals.
- Keep the no-break space (U+00A0) that the WEB puts between two closing quotes in John 5:11, Acts 20:35, and Acts 22:21, the only three in either Bible **(my call)**. JavaScript's `\s` matches it, so a plain white space rule would lose it.

Checked counts, which the tests hold: WEB has 31,103 verse numbers, KJV 31,102, each in 66 books and 1,189 chapters.

**Where the two differ.** The lookup must know these:

| In the WEB | In the KJV |
|---|---|
| Luke 17:36, Acts 8:37, Acts 15:34, and Acts 24:7 have a number and no words (a footnote says why) | Present |
| Romans 14:24-26 holds the closing praise of Romans | Romans 14 ends at verse 23 |
| Romans 16:25 has a number and no words; there is no 16:26 or 16:27 | Romans 16:25-27 holds that praise |

A verse with a number in either Bible and no words in the one asked for is **absent** there. That is seven verses in the WEB (Luke 17:36, Acts 8:37, 15:34, 24:7, Romans 16:25-27) and three in the KJV (Romans 14:24-26). Section 8 says what the lookup does with them. The script works the list out from the two texts; it is not typed by hand.

## 7. Reading a reference

`parseReference(text)` is plain code that needs no Bible text beyond the book list. It accepts what a person or a model would write:

| Form | Example |
|---|---|
| Verses, with a hyphen or an en dash | `Luke 15:3-7` |
| One verse, one chapter, several chapters, a whole book | `John 3:16`, `Psalm 23`, `Genesis 6-9`, `Jonah` |
| Across chapters | `Genesis 6:9-9:17` |
| More verses of the same chapter, each unbroken run a passage of its own | `Luke 15:3-7, 11-32` |
| Several passages | `Luke 2:1-20; Matthew 2:1-12` |
| A later part with no book takes the one before it | `Genesis 37; 39-45` |
| A book of one chapter, where a number alone is a verse | `Jude 3` is Jude 1:3 |

- **Books** go by their usual English names, their usual short forms (`Gen`, `Lk`, `1 Sam`, `Ps`, `Rev`), `Psalm` or `Psalms`, `Song of Songs`, and a leading number as `1`, `I`, `1st`, or `First`. Upper and lower case and extra spaces do not matter. A short form that could be two books is refused.
- **A version's name at the end is read and set aside**: `John 3:16 (NIV)` or `John 3:16 NIV` is John 3:16, and the answer says that the NIV was named. The words still come from the translation asked for. When the name is WEB or KJV, it is set aside and nothing is said **(my call)**: `translation` in the answer is the only label for the words.
- **Anything else is refused.** No spelling is guessed. `Luke 15:7-3`, `Luke 15:3a`, and `Luke 15:3ff` are refused **(my call)**: the caller asks again.
- **The tidy form** is one fixed spelling: full book name, `Psalm 23:1` for one psalm, a plain hyphen, `, ` between verses of a chapter, `; ` between passages, `Jude 3` for a book of one chapter. This is what an app stores. The contract allows 120 characters, so a tidy form longer than that is refused as too long.

## 8. What the lookup answers

Exported from `@swistory/story-engine/bible`. The names are the builder's to improve; what they carry is not.

```ts
lookUpPassage(reference: string, translation: Translation): Promise<PassageAnswer>
lookUpClosingVerse(reference: string, translation: Translation): Promise<PassageAnswer>
parseReference(reference: string): ParsedReference
findOtherVersion(text: string): string | null

type PassageAnswer =
  | {
      found: true;
      reference: string;            // the tidy form
      translation: Translation;
      text: string;                 // the words, no verse numbers
      verses: { book: string; chapter: number; verse: number; text: string }[];
      absent: string[];             // verses skipped, such as "Acts 8:37"
      otherVersion: string | null;  // "NIV" when the reference named one; never WEB or KJV
    }
  | { found: false; reason: Reason; otherVersion: string | null };
```

A **passage** is one unbroken run of verses. `text` joins the verses of a passage with a space, and puts a blank line between passages, so a story writer sees the gap in `Luke 15:3-7, 11-32`. A verse absent from the translation does not break a run.

| Reason | When |
|---|---|
| `unreadable` | It is not a reference: "the lost sheep", `Luke 15:7-3` |
| `no_such_book` | `Dragons 3:1` |
| `not_in_our_bibles` | A book found in Catholic or Orthodox Bibles and not in the 66 |
| `no_such_chapter`, `no_such_verse` | `Luke 30`, `Luke 15:90`, and a range that runs past the end |
| `absent_here` | Every verse asked for is absent in this translation: `Acts 8:37` in the WEB |
| `too_long` | More than 50,000 characters, or a tidy form over 120 |
| `not_a_closing_verse` | From `lookUpClosingVerse` only: more than three verses, or more than one passage, such as `Proverbs 3:5, 7` |

- **Absent verses.** Inside a longer passage they are skipped and listed in `absent`, so `Acts 8:26-40`, Philip and the Ethiopian, works in the WEB.
- **The extra books** are known by name only: Tobit, Judith, Wisdom, Sirach (also Ecclesiasticus), Baruch, the Letter of Jeremiah, 1 to 4 Maccabees, 1 and 2 Esdras, the Prayer of Manasseh, Psalm 151, Susanna, Bel and the Dragon, the Prayer of Azariah. The extra parts of Daniel and Esther answer the same way **(my call)**, because they are real places in a Catholic Bible: Daniel 3:31-100, Daniel 13 and 14, Esther 10:4 and after, and Esther 11 to 16. A range that reaches into one of them, such as `Daniel 12-13`, gets this answer too. Daniel 3:1-30 is always read as the 66 books number it.
- **50,000 characters** is the most the contract lets a passage have (`passageText`). All of Joseph, Genesis 37-50, is about 57,000, so it is refused, and `Genesis 37; 39-45` fits. A test puts the longest answer through the contract's own schema.
- **A closing verse** is one to three verses next to each other **(my call)**, so that Proverbs 3:5-6 works and the end page still fits. It may be in any of the 66 books.
- **Errors.** Every bad reference is an answer, never a throw. A throw means the code or its data is broken.
- **`findOtherVersion`** finds a version named in any text, such as the idea box: the well-known short names in capitals as whole words (NIV, NKJV, ESV, NLT, NASB, CSB, NRSV, RSV, GNT, NAB, NABRE, and the like) and their full names. It never returns WEB or KJV, and `NKJV` is not read as `KJV`. A full name made of everyday words, such as The Message, is left out, so that an ordinary idea shows no false notice. It is a hint for a notice. Nothing is refused because of it.

Loading: a book's file is imported when it is first asked for, through a form that Next.js, Trigger.dev, and Vitest can each follow without extra settings. No Bible text may load just by importing the module. Reading references and `findOtherVersion` need no Bible text, so they can run in a browser.

## 9. Telling creators about the versions

The engineer's call: creators must know the restriction. Item 5 has no screen, so it fixes the words and each screen's owner shows them. `WEB` and `KJV` are always spelled out in these lines.

| Where | Words | Who |
|---|---|---|
| Create, under the idea box, when Bible story is chosen | "You can paste a passage from any Bible as an idea. The verses in your book always come from the World English Bible or the King James Version. Most other versions need their publisher's permission." | Item 8 |
| Create, when `findOtherVersion` finds one in the idea or the reference | "You mentioned the NIV. swiStories does not offer that version. Verses in this book will come from the World English Bible." (with the name found, and the book's own translation). It says "does not offer", not "has no permission", because a few of the versions found are free to use. | Item 8 |
| Settings, Bible verses, after its present line | "Other versions need their publisher's permission, so they are not offered here." | Item 3 |
| Terms, "What you may not do" | "Do not put words from a Bible version or a book into your story book unless you have the right to use them." | Item 3 |
| Review, beside a page's words when they are edited | "Please use your own words here. Most Bible versions need their publisher's permission." | Item 9 |

Item 3 is built already and its folders are its own. Its two lines are added in its terminal stage; if it has merged by then, item 8 adds them with its own.

Item 8 also needs words for the refusals. For `not_in_our_bibles`: "This book is not in the Bibles swiStories uses. They have the 66 books shared by most Christian Bibles." For `too_long`: "This passage is too long for one story book. Choose a shorter part of it."

## 10. What the item owns

`packages/story-engine/bible/`, and its own lines in `packages/story-engine/AGENTS.md`. No migration, no environment value, no new dependency, no change to the contract. If a root guard, lint, or typecheck stumbles over the data files, the fix goes inside `bible/`; if it cannot, it is written in the handoff file, not made.

## 11. Tests and checks

- **The words match the source.** A test runs the script's own code on the committed zips in memory and compares it with the committed files, by content and not by line ends (Windows checkouts differ). The zips' fingerprints are checked too.
- **The script itself is right.** Since that test would repeat a mistake in the script, a set of verses is written out by hand in the tests: for each translation at least Genesis 1:1, Psalm 3:1, Psalm 23:1, Luke 15:4, John 3:16, 1 John 2:23, and 3 John 1:14. Then the counts in section 6, no backslash, bar, or `¶` anywhere, no space before punctuation (the three no-break spaces are the only ones allowed before a closing quote), and no verse without words except the five.
- **The test table.** `Luke 15:3-7`, `Genesis 6-9`, `1 Samuel 17`, `Ephesians 4:25`, `Mark 4:35-41`, `Matthew 21:1-11`, `Psalm 23:1`, and the sample book's and the honesty story's own references resolve in both translations.
- **Every row** of the tables in sections 7 and 8, both translations where it matters, and every place in section 6 where the two differ.
- **Every verse in both Bibles** resolves from its own tidy form, and the tidy form reads back as itself.
- **Loading.** Importing the module loads no Bible text; asking for Luke loads only Luke.

Then lint, typecheck, test, and build. No `db:check`: the schema does not change.

### The terminal stage

A short stage, with no browser walk of its own:

1. The engineer reads five passages from the lookup against a printed Bible, at least two in each translation.
2. **It loads in a real build.** No app calls the lookup yet, so a throwaway page in the creator app, not committed, shows a verse from `next build` and `next start`, and a throwaway task does the same on the Trigger.dev dev worker. If item 3 is not in `dev`, the creator app first needs `@swistory/story-engine` as a dependency and in `transpilePackages`, also not committed. Note the size it adds to each, and that no Bible text is in what a browser downloads.
3. The licence words of both Bibles are in the repo.
4. If item 3 is not merged, remind the engineer of its two lines (section 9).
5. The PR says that the Catholic books question is answered: the 66 books only.

## 12. Left to the builder

- The files and names inside `bible/`, the format of a book's file, and how it is imported.
- How the script opens a zip without a new dependency.
- The full list of short forms for books and versions.

## 13. Later

- **Another version**, with its publisher's written permission: a new set of files, plus its name in the contract's `translation` list, which is a small PR of its own and a migration for the check constraint. A licensed text would not go in this public repo unless its publisher allows it.
- **The extra books**, if the engineer changes his mind: eBible.org has both translations with them. Daniel and Esther would need care, since their longer forms number some verses differently.

## 14. The calls the agent made

For the engineer to check while reading. Each is marked **(my call)** where it appears.

1. The KJV's paragraph signs and one pair of square brackets are removed (section 6).
2. `15:3a`, `15:3ff`, and backwards ranges are refused, not guessed (section 7).
3. The extra parts of Daniel and Esther answer like the extra books (section 8).
4. A closing verse is one to three verses (section 8).
5. Three no-break spaces in the WEB are kept (section 6).
6. A reference that names WEB or KJV gets no notice; the answer's own label says which Bible the words are from (section 7).
