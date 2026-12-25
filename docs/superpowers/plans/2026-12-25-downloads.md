# Downloads Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From an approved book, make one PDF of the whole book, the cover with or without its title as a PNG, and each page's picture as a PNG.

**Architecture:** Small files in `packages/story-engine/export/`. Text is cleaned (`letters.ts`) and broken into lines (`lines.ts`) by our own pure code, so the PDF and the cover title measure and draw exactly the same lines. PDFKit places those lines and the pictures at exact spots; `@napi-rs/canvas` decodes and encodes pictures and draws the title. Fonts are base64 text in a source file.

**Tech Stack:** TypeScript 6 strict, Node 24, PDFKit 0.21, `@napi-rs/canvas` 1.2, Zod 4, Vitest 4 (globals on), `pdfjs-dist` 6 and `fontkit` 3 as dev dependencies.

**Spec:** `docs/superpowers/specs/2026-12-25-downloads-design.md`

## Global Constraints

- Change only `packages/story-engine/export/`, `packages/story-engine/package.json`, `packages/story-engine/AGENTS.md`, and `package-lock.json` (only by `npm install`). No screen, route, server action, migration, or change to the contract, the store, the storage interface, or the sample book. Do not touch `stages/`, `store/`, or `apps/creator/`.
- Run with Node 24: `export PATH=/opt/node24/bin:$PATH`. Commit as `Elmar A. Angao <elmarcera@gmail.com>` (already set). Scope: `feat(downloads): ...`. Never push.
- Never type or correct Bible verse words, in code or in a test: they come from `lookUpClosingVerse`.
- A4 upright, 210 by 297 mm. Margins of 12 mm on every side. White paper, black words. Pictures at most 186 by 139.5 mm, own shape, never cropped, centred in that box.
- Always exactly `pageCount` plus two pages. Nothing outside the margins, whatever text the contract allows.
- Fonts: Baloo 2 for the title, "The End", and headings; Nunito for the rest; all embedded. Never Helvetica.
- Colours only as the names `white`, `black`, and `transparent`. No hex, no `rgb()`.
- An error names the part ("page 3", "the cover"), never a file key or an address, and carries no `cause`.
- No name, email, id, or file key in any file made. No author in the PDF.
- Copy: no "user", "generate", "viewer"; no emoji. A character-building story never says "Bible story".
- Plain named functions. No `process.env`. Tests sit beside the source as `*.test.ts`; the whole `export` folder's tests should take well under a minute.
- Do not loosen lint, typecheck, or test settings.

## Review Focus

1. A stored picture cut off halfway: canvas decodes it with no error and an empty lower half. It must be refused, with the part named. (Task 3)
2. A letter typed as two characters, such as n + U+0303 from a Mac, must be drawn as one "ñ", not lose its mark. (Task 2)
3. Words pasted with CRLF, tabs, and many blank lines must keep their breaks without squeezing the page to nothing. (Task 2, Task 5)
4. A title with no letter our fonts have, such as one in Chinese: every download still works, and the file name keeps it. (Tasks 2, 4, 5)
5. Tall or very small cover art: the title still stays inside the safe edge. (Task 4)

## Calls made in this plan

All **(my call)**, on top of the design's own:

- The font files are Fontsource's static `.woff`, not `.woff2`: PDFKit reads the first and throws on the second.
- Which letters the fonts have is worked out once by the font script and written beside the fonts, so nothing reads a font's insides at run time.
- We break lines ourselves, at spaces only. PDFKit's own wrapping would also break after a hyphen and can add a page.
- More than one blank line in a row becomes one. Every other typed break is kept.
- A word is broken only when it does not fit a line at 14 pt; before that the size steps down for it.
- Sizes go down in steps of 4%, with no floor, because the largest text must fit.
- The end page's text starts at the top margin; "The End" is centred. The cover's picture and line sit in the middle of the sheet.
- A picture in the PDF is a JPEG of quality 90; one over 1.5 MB is made again at 85, 80, 70, then 60. So sixteen pages stay under 25 MB.
- The PDF names swiStories as its maker, not PDFKit.
- A picture is checked by its bytes (PNG, JPEG, or WebP), not by the type written beside it.
- Lines of a title are evened out, so one short word is not left alone.

## Files

| File in `export/` | Holds |
|---|---|
| `fonts/*.woff`, `fonts/LICENSE-*.txt`, `fonts/README.md` | The three source fonts and their licences |
| `fonts/write-fonts.ts` | The script that writes `font-files.ts` |
| `fonts/font-files.ts` | Made by the script: the fonts as base64, and the letters they have |
| `letters.ts` | What can be drawn: cleaning text |
| `lines.ts` | Breaking text into lines, and finding the size that fits |
| `file-name.ts` | File names |
| `errors.ts` | `DownloadError` |
| `approved.ts` | The approval check |
| `pictures.ts` | Reading a stored picture; PNG and JPEG |
| `cover-title.ts` | `drawCoverTitle` |
| `pdf-pages.ts` | The three layouts |
| `book-pdf.ts` | `makeBookPdf` |
| `book-pictures.ts` | `makeCoverPicture`, `makePagePicture` |
| `testing/read-pdf.ts`, `testing/books.ts` | Test helpers |
| `try-out/write-downloads.ts` | The script of the design's section 9 |
| `index.ts` | The public functions |

---

### Task 1: The fonts, and proof that both libraries read them

**Files:**
- Modify: `packages/story-engine/package.json`, `package-lock.json`
- Create in `packages/story-engine/export/`: `fonts/baloo-2-latin-700-normal.woff`, `fonts/nunito-latin-400-normal.woff`, `fonts/nunito-latin-700-normal.woff`, `fonts/LICENSE-baloo-2.txt`, `fonts/LICENSE-nunito.txt`, `fonts/README.md`, `fonts/write-fonts.ts`, `fonts/font-files.ts`
- Test: `packages/story-engine/export/fonts/fonts.test.ts`

**Interfaces:**
- Produces, from `fonts/font-files.ts`: `FONT_FILES: { title: string; words: string; wordsBold: string }` (base64 of the `.woff` files: Baloo 2 700, Nunito 400, Nunito 700) and `LETTER_RANGES: [from: number, to: number][]` (code points every one of the three fonts has, inclusive, in order).
- Produces, from `fonts/write-fonts.ts`: `fontFilesSource(): Promise<string>`, the text of `font-files.ts`; run as a script it writes the file.

- [ ] **Step 1: Install.** `npm install pdfkit @napi-rs/canvas -w @swistory/story-engine` and `npm install -D @types/pdfkit pdfjs-dist fontkit @types/fontkit -w @swistory/story-engine`. Check that `npm ls @napi-rs/canvas` shows one version and that the diff of the lock file only adds packages.
- [ ] **Step 2: Bring in the font files.** `npm pack @fontsource/baloo-2@5.3.1 @fontsource/nunito@5.3.1` in a new empty folder in the scratchpad; copy `files/baloo-2-latin-700-normal.woff`, `files/nunito-latin-400-normal.woff`, `files/nunito-latin-700-normal.woff`, and each package's `LICENSE` under the names above. The Fontsource packages are not dependencies. `README.md` says, in the manner of `packages/ui/fonts/README.md`: what each file is, the source and version 5.3.1, the SIL Open Font License 1.1, why `.woff` (PDFKit throws on the static `.woff2`), and how to write `font-files.ts` again.
- [ ] **Step 3: Write the failing tests** in `fonts.test.ts`:
  - `"the source file holds the font files, letter for letter"`: `font-files.ts` read as text, CRLF turned to LF, equals `await fontFilesSource()`.
  - `"PDFKit embeds each font"`: for each of the three, a `PDFDocument` made with that font (as a Buffer) as its first font writes `Baa baa “first” ñ`; `pdfjs-dist/legacy/build/pdf.mjs` reads the same words back, and the raw file contains the font's PostScript name (`Baloo2-Bold`, `Nunito-Regular`, `Nunito-Bold`) and not `Helvetica`.
  - `"canvas draws with each font"`: `GlobalFonts.register(Buffer, name)` returns a key, and the three give different widths from `measureText("Baa baa")`, each different from the width in an unregistered family name.
  - `"every character of both Bibles is in the fonts"`: collect the characters of every JSON file in `bible/text/web` and `bible/text/kjv` (arrays of chapters of verses; read with `node:fs`), and expect those outside `LETTER_RANGES` to be `[]`.
  - `"has the letters names need, and no emoji"`: every character of `ñÑáéíóúüç‘’“”–—…•·` is in the ranges; `😀` is not.
- [ ] **Step 4: Run** `npx vitest run packages/story-engine/export` and see them fail for the missing modules.
- [ ] **Step 5: Write `write-fonts.ts`** (fontkit's `characterSet`, the intersection of the three, without control characters below U+0020, U+007F to U+009F, and U+FEFF; first line of the output `// Written by fonts/write-fonts.ts. Do not edit.`), following `bible/make/write-text.ts` for how a script here finds its folder and knows it is being run. Run it with `npx tsx packages/story-engine/export/fonts/write-fonts.ts`.
- [ ] **Step 6: Run** the tests again: pass. Then `npm run lint -w @swistory/story-engine`, `npm run typecheck -w @swistory/story-engine`, and `npx vitest run tests`: pass.
- [ ] **Step 7: Commit** `feat(downloads): the fonts as source, read by PDFKit and canvas`.

---

### Task 2: Words: cleaning, breaking into lines, fitting, file names

**Files:**
- Create in `packages/story-engine/export/`: `letters.ts`, `lines.ts`, `file-name.ts`
- Test: `letters.test.ts`, `lines.test.ts`, `file-name.test.ts` beside them

**Interfaces:**
- Consumes: `LETTER_RANGES` from `./fonts/font-files`.
- Produces:
  - `drawableText(text: string): string`: what can be drawn, typed line breaks kept as `\n`.
  - `drawableLine(text: string): string`: the same on one line.
  - `type Measure = (text: string) => number`
  - `breakLines(text: string, width: number, measure: Measure): { lines: string[]; brokeWord: boolean }`
  - `evenLines(text: string, width: number, measure: Measure): string[]`: the same number of lines as `breakLines`, in the narrowest width that still gives that number.
  - `firstThatFits<T>(start: number, layOut: (size: number) => { fits: boolean; brokeWord: boolean; result: T }, readable: number): { size: number; result: T }`
  - `downloadName(title: string, part: string | null, extension: "pdf" | "png"): string`

- [ ] **Step 1: Write the failing tests.** `letters.test.ts`:

```ts
expect(drawableText("Sen\u0303or \u{1F411}Pepe\u{1F468}\u200D\u{1F469}!")).toBe("Señor Pepe!");
expect(drawableText("one\r\ntwo\rthree\u2028four")).toBe("one\ntwo\nthree\nfour");
expect(drawableText("a\n\n\n\n\nb\n")).toBe("a\n\nb");
expect(drawableText("a\t b   c \n d")).toBe("a b c\nd");
expect(drawableText("well\u2011known")).toBe("well-known"); // U+2010 and U+2011 become a hyphen
expect(drawableText("a\u202Fb")).toBe("a b");               // a space the fonts do not have
expect(drawableText("a\u00A0b")).toBe("a\u00A0b");          // one they have stays, and never breaks
expect(drawableText("羊\u{1F411}")).toBe("");
expect(drawableLine(" The\nLost  Sheep ")).toBe("The Lost Sheep");
expect(drawableText("\uD83D")).toBe("");                     // half an emoji
```

  Invisible format characters (`\p{Cf}`: zero-width space and joiner, soft hyphen, direction marks) are removed. Normalize with NFC first. When a character is left out, the spaces on its two sides become one.

  `lines.test.ts`, with `const measure = (text: string) => [...text].length`:

```ts
expect(breakLines("the lost sheep", 8, measure)).toEqual({ lines: ["the lost", "sheep"], brokeWord: false });
expect(breakLines("one\n\ntwo", 9, measure)).toEqual({ lines: ["one", "", "two"], brokeWord: false });
expect(breakLines("a abcdefghij b", 4, measure)).toEqual({ lines: ["a", "abcd", "efgh", "ij b"], brokeWord: true });
expect(breakLines("ab", 0.5, measure)).toEqual({ lines: ["a", "b"], brokeWord: true }); // never loops
expect(breakLines("", 5, measure)).toEqual({ lines: [], brokeWord: false });
expect(evenLines("the shepherd and the one lost sheep", 30, measure)).toEqual(["the shepherd and", "the one lost sheep"]);
```

  and for `firstThatFits`: it returns the start size when that fits with no word broken; a smaller size at or above `readable` that fits with no word broken before any with one broken; when none does, it starts again from `start` and takes the first that fits, broken words allowed; sizes are `start * 0.96 ** n`; it always ends for a `layOut` that fits only below size 1.

  `file-name.test.ts`:

```ts
expect(downloadName("The Shepherd and the One Lost Sheep", null, "pdf")).toBe("The Shepherd and the One Lost Sheep.pdf");
expect(downloadName("The Shepherd and the One Lost Sheep", "cover without title", "png")).toBe("The Shepherd and the One Lost Sheep - cover without title.png");
expect(downloadName('Who? "Me" / <You>: a\\b|c*', null, "pdf")).toBe("Who Me You abc.pdf");
expect(downloadName("???", "page 1", "png")).toBe("Story book - page 1.png");
expect(downloadName(" ..Noah.. ", null, "pdf")).toBe("Noah.pdf");
expect(downloadName("CON", null, "pdf")).toBe("Story book.pdf"); // a name Windows keeps for itself; also aux, nul, prn, com1 to com9, lpt1 to lpt9, any case
expect(downloadName("失われた羊", null, "pdf")).toBe("失われた羊.pdf");
```

  Taken out: `< > : " / \ | ? *`, control and format characters (`\p{C}`), and half surrogate pairs; white space becomes one space. A long title is cut at a space to at most 80 characters and at most 150 bytes in UTF-8, never inside a character (test: 120 characters of words end on a whole word; 120 four-byte emoji stay within 150 bytes and `encodeURIComponent` does not throw).
- [ ] **Step 2: Run** `npx vitest run packages/story-engine/export` and see them fail.
- [ ] **Step 3: Implement** the three files. `evenLines` narrows the width by bisection; if a word broke, it returns the plain lines.
- [ ] **Step 4: Run** the tests: pass. Lint and typecheck the workspace: pass.
- [ ] **Step 5: Commit** `feat(downloads): text that fits, and file names`.

---

### Task 3: Errors, the approval check, and pictures

**Files:**
- Create in `packages/story-engine/export/`: `errors.ts`, `approved.ts`, `pictures.ts`
- Test: `approved.test.ts`, `pictures.test.ts`

**Interfaces:**
- Consumes: `approvedBook`, `ApprovedBook`, `FileRef` from `../contract`; `FileStore` from `@swistory/shared/storage`.
- Produces:
  - `class DownloadError extends Error { code: "not_approved" | "no_such_page" | "missing_file" | "unreadable_file" | "store_unavailable"; part: string | null }`, constructed `(code, part)`, with plain messages: `This book is not approved`, `There is no page 9`, `The picture for page 3 is missing`, `The picture for page 3 cannot be read`, `The picture for page 3 could not be fetched`.
  - `checkApproved(book: unknown): ApprovedBook`
  - `type Picture = { bytes: Uint8Array; isPng: boolean; image: Image; width: number; height: number }` (`Image` from `@napi-rs/canvas`)
  - `openPicture(bytes: Uint8Array, part: string): Promise<Picture>`
  - `readPicture(files: FileStore, file: FileRef, part: string): Promise<Picture>`
  - `toPng(picture: Picture): Promise<Uint8Array>`: the same bytes when it is a PNG already.
  - `toPrintJpeg(picture: Picture): Promise<{ bytes: Uint8Array; width: number; height: number }>`
  - `PNG = "image/png"`

- [ ] **Step 1: Write the failing tests.**
  - `checkApproved` gives back the sample book; it throws `not_approved` for: state `in_review`; one page with `approved: false`; the cover not approved; a page with no picture; `null`. The message holds no value from the book.
  - `readPicture` with `createMemoryStore()`: a missing file is `missing_file` with part `page 3`; a store whose `get` throws `new Error("no books/secret-key.png")` is `store_unavailable`, and neither `message`, `stack`, nor `cause` contains `secret-key`.
  - Refused as `unreadable_file`: empty bytes; `hello`; an SVG file; a real PNG cut at half; a PNG with one byte changed in the middle of its `IDAT` data; a JPEG cut at half; a WebP cut at half. Make the JPEG and WebP with a small canvas.
  - A stored JPEG and a stored WebP, each marked `image/png` in the store, open, and `toPng` gives a PNG of the same size.
  - `toPng` of a PNG is byte for byte the stored file.
  - `toPrintJpeg`: a 3000 by 1500 picture becomes 2048 by 1024; a 100 by 50 one keeps its size; a see-through PNG becomes white (read the pixel back, each channel over 250); 2048 by 1536 of made-up noise is at most 1.5 MB (1,500,000 bytes).
- [ ] **Step 2: Run** and see them fail.
- [ ] **Step 3: Implement.** Decide the kind by the first bytes. Whole-file checks: a PNG's chunks are walked to `IEND`, each checked with `crc32` from `node:zlib`; a JPEG has an end marker (`FF D9`) in its last bytes, trailing zeros allowed; a WebP is as long as its RIFF header says. Then `loadImage`, with any throw turned into `unreadable_file`. JPEG on `white`, `imageSmoothingQuality` high, quality 90, then 85, 80, 70, 60 while over 1.5 MB; the last is taken as it is.
- [ ] **Step 4: Run** the tests, lint, typecheck: pass.
- [ ] **Step 5: Commit** `feat(downloads): only approved books, and only whole pictures`.

---

### Task 4: The cover's title

**Files:**
- Create: `packages/story-engine/export/cover-title.ts`
- Test: `packages/story-engine/export/cover-title.test.ts`

**Interfaces:**
- Consumes: `openPicture`, `toPng` (Task 3); `drawableLine`, `breakLines`, `evenLines`, `firstThatFits` (Task 2); `FONT_FILES`.
- Produces: `drawCoverTitle(cover: { art: Uint8Array; title: string; reference: string | null; position: TitlePosition }): Promise<{ bytes: Uint8Array; mimeType: "image/png"; width: number; height: number }>`

- [ ] **Step 1: Write the failing tests**, on the sample's `cover.png` (`readSampleFile`) and on plain canvases made in the test. "Changed rows" means rows where a pixel differs from the art.
  - Same width and height as the art; the bytes are a PNG.
  - `top` leaves the bottom half of the art as it was; `bottom` leaves the top half; the two differ.
  - White letters stay inside the safe edge of 5% of the width at the sides and 5% of the height at the top or bottom, for each of: `Noah`; the sample's title; a 120 character title of ordinary words; 120 times `W`; each with a reference and without, at `top` and `bottom`, on art of 1024 by 768, 768 by 1024 and 64 by 48. Find letters on black art, where the shade changes nothing.
  - Ordinary titles (`Noah`, the sample's, and the 120 characters of words) take one to three lines and, with the reference, at most 38% of the height. 120 times `W` fits too.
  - On white art, the pixels behind the letters are dark enough: white on them is at least 4.5 to 1. The shade fades: no two neighbouring rows of the shade differ by more than 12 of 255 on white art, outside the letters.
  - The reference adds a line under the title, in smaller letters.
  - A title with an emoji draws the same picture as the title without it. A title of `失われた羊` with no reference gives back the art, byte for byte.
  - Bytes that are no picture: `unreadable_file`, part `the cover`. An empty title or one over 120 characters is not refused: this function draws what it is given.
- [ ] **Step 2: Run** and see them fail.
- [ ] **Step 3: Implement.** Register the two fonts once under names of our own (`swiStories Title`, `swiStories Words`) and set `ctx.lang = "en"`. Title in Baloo 2 bold, start size 13% of the height, line height 1.05; the reference in Nunito bold at 45% of the title's size, one line, made smaller if it is wider than the safe width. A layout "fits" when title and reference are inside a third of the height and at most three lines; if no size down to 4% of the height does so, more lines are allowed and only the third of the height counts. Place lines by their real ink (`actualBoundingBox*`), not the font's box, so nothing leaves the safe edge. The shade: `black` at an even strength behind the text, then fading to `transparent` over at least 15% of the height with a smooth curve of several stops through `globalAlpha`, plus a soft black shadow on the letters.
- [ ] **Step 4: Run** the tests: pass. Then write the four pictures (short and long title, top and bottom, on the sample cover) to the scratchpad, open them, and fix what looks wrong. Say in the report what was seen. Lint, typecheck: pass.
- [ ] **Step 5: Commit** `feat(downloads): the title drawn on the cover`.

---

### Task 5: The PDF

**Files:**
- Create in `packages/story-engine/export/`: `pdf-pages.ts`, `book-pdf.ts`, `testing/read-pdf.ts`, `testing/books.ts`
- Test: `packages/story-engine/export/book-pdf.test.ts`

**Interfaces:**
- Consumes: Tasks 1 to 4; `lookUpClosingVerse(reference, translation)` from `../bible` (`{ found: true, text, reference, ... } | { found: false, ... }`); `sampleBook`, `honestyDraft`, `longestPage` from `../sample/book`; `withSampleFiles` from `../sample`.
- Produces:
  - `makeBookPdf(book: ApprovedBook, files: FileStore): Promise<Download>` and `type Download = { bytes: Uint8Array; mimeType: "application/pdf" | "image/png"; fileName: string }`
  - `coverPictureOf(book: ApprovedBook, files: FileStore): Promise<Picture>`: the titled cover, always drawn from `cover.art` with `titlePosition`, and with the reference only on a Bible story with `showReference` on. `cover.titled` is never read. Task 6 uses it.
  - `testing/books.ts`: `bookWith(changes)`, `bookOfPages(count: 6 | 10 | 14)` (repeats the sample's pages with new ids, numbers, and an age band kept valid), `characterBook()` (from `honestyDraft` with the sample's pictures, approved), and `sampleFiles()` (a memory store with the sample's files). Each book passes `approvedBook`.
  - `testing/read-pdf.ts`: `readPdf(bytes)`: per page its size, its lines of text with position, size, and font name, its pictures' boxes, and `inkBox(page)`, the box in mm of what is not white when the page is drawn with pdfjs on a canvas.

- [ ] **Step 1: Write the failing tests** in `book-pdf.test.ts`:
  - 6, 10, and 14 pages give 8, 12, and 16, each 595.28 by 841.89 points; each page's words read back in order (white space evened out).
  - Every font in the file is embedded and is Baloo 2 or Nunito; `Helvetica` is nowhere in the file. "The End" is in Baloo 2.
  - Story page `n` shows `n` at the bottom; the cover and the end show no number.
  - Pictures: 186 mm wide on the cover and story pages for 4 by 3; a square one is 139.5 mm, centred; a 3 by 1 one is 186 by 62 mm, inside the box.
  - Starting sizes: 25 ordinary words at 28 pt (ages 3 to 5), 50 at 22 pt (6 to 8), and `longestPage` at 18 pt (9 to 12).
  - Typed line breaks are kept: `"One.\n\nTwo."` is two lines with a gap.
  - The largest the contract allows, in one book for ages 9 to 12: a 1500 character page of 90 long words; a page that is one 1500 character word; a page of 90 one-letter words each on its own line with blank lines between; a 120 character title; a 120 character reference (a list of passages) and an 80 character value in the character-building one; five questions of 300 characters; a three verse closing verse. Exactly `pageCount` plus two pages; `inkBox` inside 12 mm on every side (0.5 mm allowed); every word is there; the words do not run into the page number or the picture.
  - The cover's line: `A Bible story · Luke 15:3-7`, also with `showReference` off; `A character-building story · Honesty`; and nothing in a character-building book's file text matches `/bible story/i`.
  - The end: `The End`; `This story is from the Bible: Luke 15:3-7` for a Bible story only; `Talk about it` and every question; the closing verse's words equal `lookUpClosingVerse(...)`'s `text`, in both translations, with `Ephesians 4:25 (WEB)` or `(KJV)`; a reference that is not found (`Ephesians 40:1`) prints the reference and no words.
  - Refused: in review; one page not approved; a missing file on page 3 (`missing_file`, `page 3`); a file on page 2 that is not a picture (`unreadable_file`, `page 2`).
  - `cover.titled` pointing at a file that is not there changes nothing. A book with a different `titlePosition` gives a different cover picture.
  - An emoji in a title, a page, and a question crashes nothing and leaves no box in the text. A title in Chinese works, and the file name keeps it.
  - About the file: its title is the book's title, its language `en`, no Author; Creator and Producer are `swiStories`.
  - Nothing private: with compression off or the streams opened, neither the owner's id, the book's id, a page's id, any file key, nor the idea is in the file.
  - Size: 14 pages and a cover of 2048 by 1536 noisy, detailed PNG give a PDF under 25,000,000 bytes. (One noisy picture can stand behind every key.)
- [ ] **Step 2: Run** and see them fail.
- [ ] **Step 3: Implement.** `new PDFDocument({ size: "A4", margin: 0, autoFirstPage: false, font: <Nunito as a Buffer>, lang: book.language, displayTitle: true, info })`; the types say `font` is a string, so keep any cast in one place. Every line is drawn by itself with `lineBreak: false` at an exact spot; measure with `widthOfString`. Pictures are read, turned to JPEG, and placed one at a time, inside the page loop. Collect the chunks and reject on the stream's `error`; if a page fails, destroy the document and throw.
  - Cover: the picture and, 8 mm under it, the line in Nunito bold 20 pt, centred, wrapped and made smaller if it must; the two together in the middle of the sheet. The value starts with a capital.
  - Story page: picture box at the top margin; words 8 mm under the box, Nunito, line height 1.4, left aligned; number in Nunito 14 pt centred on the bottom margin, with at least 6 mm between it and the words.
  - End, at scale 1: "The End" Baloo 2 bold 56 pt centred; the Bible line Nunito bold 20; the verse Nunito 20 and its reference Nunito bold 18; "Talk about it" Baloo 2 bold 28; questions Nunito 20 with a `•` and a hanging indent; line height 1.4. `firstThatFits` finds one scale for all of it.
- [ ] **Step 4: Run** the tests: pass. Turn the pages of the sample's PDF and of the largest book's into pictures (`pdftoppm -r 60 -png`), look at them, and fix what looks wrong. Say in the report what was seen. Lint, typecheck: pass.
- [ ] **Step 5: Commit** `feat(downloads): the whole book as one PDF`.

---

### Task 6: The pictures by themselves, the public door, and the try-out script

**Files:**
- Create in `packages/story-engine/export/`: `book-pictures.ts`, `index.ts`, `try-out/write-downloads.ts`
- Modify: `packages/story-engine/AGENTS.md`
- Test: `book-pictures.test.ts`, `try-out/write-downloads.test.ts`

**Interfaces:**
- Consumes: `coverPictureOf`, `Download`, `makeBookPdf` (Task 5); `readPicture`, `toPng`, `checkApproved`, `DownloadError` (Task 3); `downloadName` (Task 2); `drawCoverTitle` (Task 4).
- Produces: `makeCoverPicture(book: ApprovedBook, files: FileStore, options: { withTitle: boolean }): Promise<Download>`, `makePagePicture(book: ApprovedBook, files: FileStore, pageNumber: number): Promise<Download>`, and from `index.ts` those two, `makeBookPdf`, `drawCoverTitle`, `DownloadError`, and the type `Download`. `writeDownloads(folder: string): Promise<string[]>` in the script.

- [ ] **Step 1: Write the failing tests.**
  - The cover without its title is the art, byte for byte, named `The Shepherd and the One Lost Sheep - cover without title.png`; with it, it equals `drawCoverTitle` of the art with the book's position and reference, named `... - cover.png`. With `showReference` off, and on a character-building book, the reference is not drawn.
  - `makePagePicture(book, files, 1)` is the stored PNG byte for byte, named `... - page 1.png`; a stored JPEG comes out as a PNG of the same size.
  - Refused: pages `0`, `7`, `1.5`, and `NaN` (`no_such_page`); a book in review, and one with an unapproved page, from both functions; a missing file.
  - `@swistory/story-engine/export` (imported by that name) exports exactly the four functions and `DownloadError`.
  - `writeDownloads` into a new temporary folder writes files that all are there and not empty: the PDF, both covers, six page pictures, a cover with the title at the top and one at the bottom, a PDF whose first page is `longestPage` (a book for ages 9 to 12), and the character-building story's PDF.
- [ ] **Step 2: Run** and see them fail.
- [ ] **Step 3: Implement**, with the header comment `// Server only: ...` in `index.ts` as in `sample/index.ts`. The script is `npx tsx packages/story-engine/export/try-out/write-downloads.ts <folder>`; with no folder it says how to run it and exits with 1. It makes the folder if it is not there and prints each path with its size. It may use `testing/books.ts`.
- [ ] **Step 4: `AGENTS.md`**: fill the `export/` row (item 7); add to the overview only if it is now wrong ("and later ... the downloads"); add conventions: ask `@swistory/story-engine/export`; approval is checked when it runs; nothing is stored; the title is drawn by `drawCoverTitle`, never in the browser; and gotchas: `font-files.ts` is made by its script; only `.woff` works in PDFKit; `pdfkit` and `@napi-rs/canvas` must stay outside a Next.js bundle (`serverExternalPackages`); canvas draws half a picture without an error, so open one only with `readPicture`. Add the two script commands.
- [ ] **Step 5: Run** the tests, `npx vitest run tests`, lint, typecheck: pass. Run the script into the scratchpad.
- [ ] **Step 6: Commit** `feat(downloads): each picture by itself, and a script to try it all`.

---

### After the tasks (the controlling session)

- [ ] A review of the whole branch and one round of fixes.
- [ ] `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`. The schema does not change, so `db:check` is not needed.
- [ ] Look at every file the script writes.
- [ ] The handoff file `docs/superpowers/plans/2026-12-25-downloads-handoff.md`, then push `feat/downloads`. No PR, no merge.
