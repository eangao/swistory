# Handoff: the Bible lookup (roadmap item 5)

From the cloud session (stage 1) to the terminal session (stage 2). Branch: `feat/bible-lookup`, started from `docs/bible-lookup-design` with `dev` merged in (`dev` had nothing new). No PR is open.

The design could be built as written. Nothing in it had to change.

- **Design:** `docs/superpowers/specs/2026-12-25-bible-lookup-design.md`
- **Plan:** `docs/superpowers/plans/2026-12-25-bible-lookup.md`

It was built with a fresh subagent for each task and a review after each, then a review of the whole branch and one round of fixes.

## What was built

All in `packages/story-engine/bible/`, imported as `@swistory/story-engine/bible`:

- **`lookUpPassage` and `lookUpClosingVerse`**: a written reference to its exact words in the WEB or the KJV, or a reason why not.
- **`parseReference` and `findOtherVersion`**: plain code with no Bible text, safe in a browser.
- **`text/`**: the 66 books in both Bibles, one JSON file each, with the verse counts and the list of absent verses. A script makes them; nobody edits them by hand.
- **`make/`**: that script. `npx tsx packages/story-engine/bible/make/write-text.ts` writes `text/` again from the two zips, and a test holds the two equal.
- **`LICENCES.md`**: both Bibles' licence words, the source, the date, and the fingerprints.
- Item 5's lines in `packages/story-engine/AGENTS.md`.

No migration, no environment value, no new dependency, and no change to the contract or to a `package.json`.

## What was left out

- The messages for creators (the design's section 9). They belong to items 3, 8, and 9.
- The `CHANGELOG.md` line and the roadmap row, which stage 2 finalizes.

## Checks

Run on the last code commit, on Node 24, with no cached results:

| Check | Result |
|---|---|
| `npm run lint` | passed |
| `npm run typecheck` | passed |
| `npm run test` | passed, 1,097 tests in 37 files (411 before this item) |
| `npm run build` | passed |
| `npm run db:check` | not run: the schema does not change |

Also done here:

- **The words, twice over.** Two readers written separately from the script (one by the controlling session, one by a reviewer) took the text out of the source again. Both match the committed files on all 62,205 verse numbers.
- **A real build.** In a scratch copy, not committed, a page in the creator app showed Luke 15:3-4 (WEB) from `next build` and `next start`, and a second page used the parser in the browser. No Bible text was in what the browser downloads. The copy needed `@swistory/story-engine` in `transpilePackages`. An esbuild bundle, the tool Trigger.dev builds with, gave one file per book: 8.7 MB in all, and 33 KB for the first file.

## For the terminal session

1. The engineer reads five passages from the lookup against a printed Bible, at least two in each translation.
2. The design's throwaway page and throwaway task (section 11, step 2). The page worked here; **the task on the Trigger.dev dev worker has not been tried**. Note the size added to each.
3. Read `bible/LICENCES.md`. The KJV's web address in it was not opened from here.
4. If item 3 is not merged, remind the engineer of its two lines (section 9).
5. Run the checks on Windows. The tests compare text without regard to line ends, but that was only run on Linux.
6. The changelog line, the roadmap row, and the PR. The PR says that the Catholic books question is answered: the 66 books only.

## For the items that use it

- **Item 8, `absent_here`:** the WEB answers this for Romans 16:25-27, but prints the same praise at Romans 14:24-26. The words on screen should not say the passage is missing from that Bible.
- **Item 8, `no_such_verse`:** say "in the Bibles swiStories uses". Some Bibles number verses that these two do not, such as 3 John 15.
- **Item 8, `unreadable`:** this is also the answer for a real book written in longer words (`Luke chapter 15`, `First Book of Samuel 3`). Show an example of the form, such as Luke 15:3-7.

## Calls made without the engineer

Beyond the design's own six:

1. **Files.** The text is JSON, one verse on a line, and each file has its own written-out import. Bundlers read computed paths differently.
2. **The script is strict.** It stops on a formatting mark it does not know or a verse out of order.
3. **Verses after a comma go up and never repeat.** `Luke 15:11, 3` is refused. Passages between semicolons may be in any order.
4. **Pieces that touch are joined.** `Proverbs 3:5, 6` is stored as `Proverbs 3:5-6`, and `Genesis 37; 38` as `Genesis 37-38`.
5. **Refused as unreadable:** `Luke 15:3-7, 16:1`, `Genesis 37, 39`, `Genesis 6-9:17`, `John 3.16`, and a dash longer than an en dash.
6. **A name that could be two books** (`Jud 3`), or a numbered book with no number (`Corinthians 13`), is unreadable, not "no such book". `Phil` is Philippians.
7. **`Psalm` or `Psalms`:** `Psalm` for one, `Psalms` for a range or the whole book.
8. **More extra books than the design lists.** 1 Enoch, Jubilees, and 3 and 4 Esdras (also written Ezra) answer `not_in_our_bibles` too. Verse numbers inside the extra parts are not checked, so `Psalm 151:99` gets the same answer.
9. **`Daniel 12-15`** is `no_such_chapter`: the made-up end decides over the extra one.
10. **A closing verse is counted by the verses asked for**, absent ones included.
11. **Versions.** At the end of a reference a version's name counts in any case, with or without brackets, or after a comma. In other text a short name must be in capitals. `NET`, `AMP`, `MSG`, `GW`, `JB`, and full names made of everyday words count only at the end of a reference. The first version named is the one returned.
12. **Plain ways of writing are read:** a leading "The", "Book of", or "Gospel of"; `Revelations`; one closing full stop.
13. **`no_such_book` is said only of a one-word name**, such as `Dragons 3:1` or `3 Samuel 1`. Longer words may hold a real book (`Tobit chapter 4`, `See John 3:16`), so they are unreadable. This last change was made and tested by the controlling session after the final re-review, so no reviewer has read it. A misspelled book (`Mathew 5:3`) does answer `no_such_book`.
14. **The plan was not shown to the engineer first**, because the prompt said he was not at the keyboard.

## Left as it is

Small things the reviews found and nobody needs now:

- The script takes out every square bracket, not only the pair in 1 John 2:23. That pair is the only one in either source today.
- An unclosed footnote in a new source could swallow a verse. The order check catches most of these.
- One zip test accepts any error, not a named one.
- Newer version names (`NIV2011`, `ISV`, `NCB`) are not found, and `NASB 1995` with a space is unreadable.
- The commit that adds the script fails its own test until the next commit adds the text.
- `Ruth; (NIV)`, a version alone after a semicolon, is unreadable and does not say that the NIV was named.
