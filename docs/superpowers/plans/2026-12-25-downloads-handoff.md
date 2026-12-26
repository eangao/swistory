# Handoff: downloads (roadmap item 7)

From the cloud session (stage 1) to the terminal session (stage 2). Branch: `feat/downloads`, started from `docs/downloads-design` with `dev` merged in (`dev` had nothing new). No PR is open.

The design could be built as written, with PDFKit and `@napi-rs/canvas`. The fallback in its section 12 was not needed.

- **Design:** `docs/superpowers/specs/2026-12-25-downloads-design.md`
- **Plan:** `docs/superpowers/plans/2026-12-25-downloads.md`

It was built with a fresh subagent for each task and a review after each, then a review of the whole branch and one round of fixes.

The branch also carries item 6's design and its cloud prompt, because the design branch had them. Nothing of item 6 is built here.

## What was built

All in `packages/story-engine/export/`, imported as `@swistory/story-engine/export`, server only:

| Function | Gives |
|---|---|
| `makeBookPdf(book, files)` | The whole book as one A4 PDF |
| `makeCoverPicture(book, files, { withTitle })` | The cover as a PNG |
| `makePagePicture(book, files, pageNumber)` | One page's picture as a PNG |
| `drawCoverTitle({ art, title, reference, position })` | A cover with its title, for the cover screen before approval |

- The first three answer `{ bytes, mimeType, fileName }` and refuse a book that is not wholly approved.
- `DownloadError` has a `code` (`not_approved`, `no_such_page`, `missing_file`, `unreadable_file`, `store_unavailable`) and a `part`, such as "page 3". It never holds a file key.
- `fonts/`: Baloo 2 bold, Nunito regular, and Nunito bold from Fontsource 5.3.1, with their licences, and the script that writes them into `font-files.ts` as text.
- `try-out/write-downloads.ts`: the design's section 9.
- Item 7's lines in `packages/story-engine/AGENTS.md`.

New dependencies, all in `packages/story-engine/package.json`: `pdfkit` and `@napi-rs/canvas`; for tests and the font script only, `@types/pdfkit`, `pdfjs-dist`, `fontkit`, and `@types/fontkit`.

No migration and no environment value. Nothing changed in the contract, the store, the storage interface, or the sample book.

## What was left out

- The buttons and the route. They are item 9's.
- The `CHANGELOG.md` line and the roadmap row, which stage 2 finalizes. The root `AGENTS.md` layout table does not mention downloads yet either.

## Checks

Run on the last code commit, on Node 24:

| Check | Result |
|---|---|
| `npm run lint` | passed |
| `npm run typecheck` | passed |
| `npm run test` | passed, 2138 tests in 112 files (1981 tests before this item) |
| `npm run build` | passed; no app imports this code yet, so see the next paragraph |
| `npm run db:check` | not run: the schema does not change |

**A real build, tried once.** In a scratch copy, not committed, a throwaway route in the creator app served the sample's PDF from `next build` and `next start` in about 0.3 s, with all three fonts. It needed this line in `next.config`, and without it the build failed:

```ts
serverExternalPackages: ["pdfkit", "@napi-rs/canvas"],
```

That route skipped sign in, used the sample's own files, and did not stream. It was run on Linux, not on Vercel.

**Size and time.** 14 pages and a cover of 2048 by 1536 grainy PNGs gave a 20.7 MB PDF in one test and 15.4 MB in about 3 s in another. Real pictures should be smaller. The sample's PDF is about 0.3 MB.

## What was looked at

As pictures on a screen, never on paper:

- every page of the sample's PDF;
- the cover, the first page, and the end page of the character-building story and of the PDF with the longest page;
- the largest book the contract allows: a 120 character title, 1500 character pages, five questions of 300 characters, and a three verse closing verse;
- covers with a short, a normal, and a very long title, at the top and at the bottom, and one tall cover.

Nothing was cut off or ran onto an extra sheet.

## For the terminal session

1. The design's section 11, in order. The script is `npx tsx packages/story-engine/export/try-out/write-downloads.ts <folder>`.
2. **Judge the shade behind the title.** It is strong on a pale sky, like a grey band that fades out, so that white letters pass 4.5 to 1 on white art. `SHADE` in `cover-title.ts` is the one number to change; a test holds the contrast.
3. **A title at the bottom of the sample's cover** lies over the shepherd's robe and the sheep. That art has no calm area there; item 11's covers should leave one.
4. For step 6 of section 11, start from the `next.config` line above, and stream the answer.
5. Run the checks on Windows. They were only run on Linux.
6. The changelog line, the roadmap row, the root `AGENTS.md` row, and the PR.

## For the items that use it

- **Item 9:** `drawCoverTitle` takes a title of any length, and one of 5000 letters blocked the process for about 2 s. Its route has to check the title and the reference with Zod first (the contract's limit is 120 each).
- **Item 9:** the three book functions check approval, not ownership. Read the book with `getBook(db, id, { ownerId })` first.
- **Item 11:** a page's picture stored as PNG goes out byte for byte, with whatever the provider wrote inside the file. Check that it holds no prompt or other text.

## Calls made without the engineer

Beyond the design's own:

1. **The font files are `.woff`.** PDFKit reads them, and throws on the same fonts as `.woff2`.
2. **We break lines ourselves,** at spaces only, so nothing wraps differently from what was measured and no page is added. Words joined by a non-breaking space stay together when they fit a line, and break like other words when they do not.
3. **More than one blank line in a row becomes one.** Every other typed break is kept.
4. **A word is cut only if it does not fit a line at 14 pt.** Before that the words get smaller.
5. **Sizes step down by 4%, with no lowest size.** Each page has its own size. The extreme case, 90 one-letter words each on its own line with blank lines between, comes out at about 1.3 pt, which nobody can read.
6. **The cover's picture and line sit in the middle of the sheet.** The end page starts at the top, with "The End" centred.
7. **Pictures in the PDF are JPEG at quality 90,** and lower only when one is over 1.5 MB. At most 2048 pixels on the longer side.
8. **A cut or damaged picture is refused.** The canvas would draw half of it and say nothing. A PNG is checked all through; a JPEG or WebP only for its end, so damage in the middle of one is not seen.
9. **A title takes at most 30% of the height,** not a full third. With the safe edge and the fade, a third would darken the other half too.
10. **A very long title on a tall cover** takes more than three lines. On a 4 by 3 cover, ordinary titles stay at one to three.
11. **A closing verse that is found prints the lookup's tidy reference,** so "Eph 4:25 NIV" never stands under the words of the WEB. Read mode prints it as typed.
12. **The PDF names swiStories as its maker,** not PDFKit.
13. **A title with none of our fonts' letters,** such as one in Chinese, leaves the cover without a title. The file name keeps it.
14. **A letter our fonts lack is left out whole:** "Łukasz" is drawn as "ukasz". This follows the design. A wider font file would fix it.
15. **A reference is always one line on the cover picture,** so a very long one is tiny there. The line under the picture wraps and stays readable.
16. **A file name** holds at most 80 characters of the title and 150 bytes. A title that is a name Windows keeps for itself, such as "CON", becomes "Story book".
17. **The plan was not shown to the engineer first,** because the prompt said the engineer was not at the keyboard.

## Left as it is

- On art more than about seven times taller than wide, a wide letter could pass the safe edge.
- A cut JPEG followed by other bytes that happen to hold an end marker would open.
- The try-out script's message when it gets no folder has no test.
- Commit trailers name the model that wrote each commit, so they differ.
