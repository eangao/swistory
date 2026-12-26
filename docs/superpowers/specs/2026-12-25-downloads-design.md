# Downloads

Roadmap item 7. Written 2026-12-25 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent. The engineer asked for a recommendation and took it with two changes: the whole book, cover included, is one PDF, and there is no ZIP, because many grown-ups would not know what to do with one.

## 1. Why

A parent, teacher, or ministry leader wants the finished book in a child's hands, on paper. They print it at home, at school, or at a small print shop, and staple it **(my call; the engineer did not say how a book is printed)**. They may also want one picture by itself, to print or to send to someone.

Many of them are not technical. So: one press, one ordinary file, a name they recognise, nothing to unpack.

## 2. Goals, non-goals, anti-goals

**Goals**

- One PDF holds the whole book: the cover, every story page, and the end page. It prints well on plain A4 with no settings changed.
- The cover, with or without its title, and each page's picture can be downloaded one at a time, each as a PNG.
- The title is drawn by the app, so its spelling is always right.
- The same drawing code serves the cover screen (item 9).

**Non-goals**

- Any screen, route, or button. Item 9 builds the Download part of the Share screen on these functions (section 8).
- A ZIP, or a "download all pictures" button.
- A print shop file with bleed and crop marks, and a file already arranged for folding. The first can come with "a printed book by post".
- Video and its thumbnail (item 16). Other paper sizes.
- A migration, or any change to the contract.

**Anti-goals** (a failure even if it works)

- A page no adult approved is in a download.
- Words cut off, shrunk past reading, or running onto an extra sheet.
- A Bible verse with wrong words, or a character-building story called a Bible story.
- A PDF with a hole where a picture should be.
- Anything about the grown-up's account in a file: no name, email, or id.

## 3. Approaches

The paper:

1. **A4 upright, one story page on each side of a sheet (picked).** Common paper, no trimming, room for large words. The cost: white margins, so it looks homemade.
2. **8 by 8 inches square,** the source documents' example. Closest to a shop-bought picture book, but it has to be trimmed, and our 4 by 3 pictures do not fill a square.
3. **Arranged for folding.** A small booklet, but the pages are out of order on a screen, and one wrong printer setting ruins it.

The first gives most of the third: the cover, the story pages, and the end page make 8, 12, or 16 pages, always a multiple of four, so a printer's own "Booklet" setting folds the same PDF into an A5 book with the end page on the back.

How the PDF is made **(my call)**:

1. **PDFKit (picked).** It places pictures and words at exact spots and can measure text before drawing it, which is what fitting the words needs.
2. **`@react-pdf/renderer`.** Nicer for flowing documents. Ours has three fixed layouts, and it brings React into this package.
3. **A hidden browser printing a web page.** Heavy and slow on the hosting.

The title is drawn on the cover with `@napi-rs/canvas`, which also turns pictures into PNG or JPEG.

## 4. Where things live

| Place | Holds |
|---|---|
| `packages/story-engine/export/` | Everything this item builds, its fonts, and its try-out script |
| `packages/story-engine/package.json` | `pdfkit`, `@napi-rs/canvas`, and `@types/pdfkit`; and the lock file by `npm install` |
| `packages/story-engine/AGENTS.md` | The lines for what this adds |

Item 6 may be open at the same time. It owns `stages/`, one file in `store/`, and parts of `apps/creator`. This item touches none of them.

## 5. What it offers

From `@swistory/story-engine/export`, server only. Names are the builder's to improve; the inputs and rules are fixed.

| Function | Takes | Gives |
|---|---|---|
| `makeBookPdf` | an approved book, the file store | the PDF |
| `makeCoverPicture` | an approved book, the file store, with the title or without | a PNG |
| `makePagePicture` | an approved book, the file store, a page number | a PNG |
| `drawCoverTitle` | the art's bytes, the title, the reference or null, `top` or `bottom` | a PNG with its width and height |

- Each of the first three answers `{ bytes, mimeType, fileName }`.
- **Approval.** The first three check the book against the contract's `approvedBook` when they run, not only by type, and refuse anything else. `drawCoverTitle` takes no book: the cover screen needs it before approval.
- **The titled cover is always drawn from the art,** in the PDF and in the PNG, with the book's `titlePosition` and `showReference`. The stored `cover.titled` is not read **(my call)**: it may be empty, and drawing takes a moment. The reference is drawn only on a Bible story with `showReference` on.
- **A missing or unreadable file** stops the whole download with an error that names the part ("page 3"), never the key or an address.
- **Nothing is stored (my call).** A download is made when asked for. A stored PDF would go stale when a page is edited, and would be left behind when a book or an account is deleted, since no row names it.
- **File names (my call):** `The Shepherd and the One Lost Sheep.pdf`, `... - cover.png`, `... - cover without title.png`, `... - page 1.png`. Characters that Windows, Android, or iOS refuse are taken out, and a long title is shortened. If nothing is left, the name is `Story book`.
- A picture stored as JPEG or WebP is turned into a PNG. One stored as PNG goes out byte for byte.

## 6. The PDF

A4 upright, 210 by 297 mm. Margins of 12 mm on every side, which home printers can reach. White paper and black words: no coloured backgrounds, which use up ink **(my call)**.

```
 Cover               Story page           The end
+----------------+  +----------------+  +----------------+
|                |  | +------------+ |  |    The End     |
| +------------+ |  | |  picture   | |  |                |
| | Title      | |  | |            | |  | This story is  |
| |            | |  | +------------+ |  | from the Bible:|
| |   picture  | |  |                |  | Luke 15:3-7    |
| +------------+ |  | The shepherd   |  |                |
|                |  | counted his    |  | verse, if any  |
| A Bible story  |  | sheep...       |  |                |
| Luke 15:3-7    |  |                |  | Talk about it  |
|                |  |       1        |  | - question     |
+----------------+  +----------------+  +----------------+
```

- **Pictures** are the full width between the margins, 186 mm, and keep their own shape. Nothing is cropped. A picture of another shape is fitted inside the 186 by 139.5 mm box, centred.
- **Cover:** the titled picture, and under it the line Read mode shows: "A Bible story · Luke 15:3-7", or "A character-building story · Honesty". A Bible story's reference is on this line even when `showReference` is off, which only takes it off the picture **(my call)**: a Bible story always carries its reference.
- **Story page:** the picture, the words, and the page's number at the bottom. The cover and the end have no number, so the numbers match Read mode.
- **Words,** in Nunito, left aligned, never hyphenated. Line breaks the grown-up typed are kept. Starting sizes **(my call)**: 28 pt for ages 3 to 5, 22 pt for 6 to 8, 18 pt for 9 to 12. If the words do not fit, the size steps down until they do. The most words a band allows, in ordinary English, must fit at the starting size.
- **The end** has what Read mode's end page has: "The End"; for a Bible story its reference; the closing verse, if the book has one, with its reference and "WEB" or "KJV"; and "Talk about it" with the questions. The whole page shrinks together until it fits. No picture **(my call)**.
- **The closing verse's words** come only from `lookUpClosingVerse`, with the book's translation. If the lookup does not find it, the reference is printed without words, as Read mode does.
- **Always** exactly `pageCount` plus two pages, whatever the text. The contract allows up to 1500 characters on a page with very long words, and five questions of 300 characters: these must fit too, however small. One "word" too long for a line at a readable size is broken across lines, with no hyphen.
- **Fonts** are embedded: Baloo 2 for the title, "The End", and headings, and Nunito for the rest. PDFKit's built-in Helvetica is never used.
- **About the file:** its title is the book's title and its language is English. No author.

**Size.** Pictures go into the PDF as JPEG at high quality, at most 2048 pixels wide, on white if they have see-through parts. A sixteen page book of real pictures as PNG could pass 80 MB, too much for a phone or an email. The aim is under 25 MB with 2048 by 1536 pictures. Pictures are worked through one at a time, so the memory used stays small.

## 7. The cover's title

- Drawn at the art's own size, in Baloo 2 bold, centred, at the top or the bottom, inside a safe edge of about 5% of the picture.
- White letters on a soft dark shade that fades into the picture, so they read on any art **(my call)**.
- A title is one to three lines and shrinks to fit. It may take up to about a third of the height. The longest title the contract allows, 120 characters, must fit, on more lines if it has to.
- The Bible reference, when shown, is one smaller line under the title.
- The colours are plain `white` and `black`, so no colour is written outside the theme file.

**Letters the fonts do not have.** The fonts hold the Latin letters English and Filipino names need, curly quotes, and dashes. Anything else, such as an emoji, is left out of what is drawn, and never crashes a download **(my call)**. A test looks at every character of both Bibles' text, so no verse ever loses one. If one is missing there, the font file is widened, not the verse changed.

**The font files.** PDFKit cannot read our variable `woff2` files. The item adds fixed-weight ones from `@fontsource/baloo-2` and `@fontsource/nunito` (5.3.1, the same source and licence as `packages/ui/fonts`), only the weights used, with their licence texts. They must reach a real build without a folder that a deployment could forget, so the recommended way is to write them into a source file as text **(my call)**.

## 8. What other items need to know

**Item 9 (Review, Cover, Characters)** gains the Download part of the Share screen, `mock/15-share.html`. No item had it.

- The main button: "Download the whole book (PDF)", with the line "Cover, every page, and the end page."
- Below it, smaller: "Cover with title", "Cover without title", and the pages' pictures as small tiles, each with its own Download button. No ZIP.
- Downloads are free, and open only when the whole book is approved. This includes the download buttons on the cover screen.
- A route reads the book for its owner, calls the function, and **streams** the answer: the hosting refuses a plain answer over 4.5 MB but not a streamed one. It names the file with `Content-Disposition`, and it tells the browser not to keep a copy.
- It may take some seconds, so the button says so while it works.
- The cover screen shows what `drawCoverTitle` made, not a copy drawn in the browser, so what the grown-up approves is what prints. It saves that file with `setCoverTitle`.
- The creator's `next.config` needs `pdfkit` and `@napi-rs/canvas` in `serverExternalPackages`. This item's terminal stage finds the exact lines and writes them in the handoff file.

**Item 11 (Real pictures)** makes page pictures and cover art 4 by 3, at **2048 by 1536 pixels** or the nearest the model offers. At 186 mm wide that prints at about 280 dots per inch. The sample's 1024 by 768 prints at about 140, which is soft but readable. The cover's scene leaves a calm area where the title goes.

## 9. Trying it with no screen

A script in `export/` writes every download of the sample book to a folder it is given: the PDF, both covers, the page pictures, a cover with the title at the top and one at the bottom, a PDF that uses `longestPage`, and a PDF of the character-building story with the sample's pictures. Nothing it writes is committed.

## 10. Tests

Built test first, on the sample book and the memory file store. PDFs are read back with a PDF reader (a dev dependency; `pdfjs-dist` is the likely one). What must be proved:

- **The pages:** books of 6, 10, and 14 pages give 8, 12, and 16, all A4 upright, each with its words, in order.
- **Every font** in the file is embedded, and is Baloo 2 or Nunito.
- **The words fit:** the longest page at 18 pt; the contract's largest text, title, and end page with no extra sheet and nothing outside the margins.
- **Both kinds of story:** the right line on the cover, and a character-building story never says Bible story.
- **The verse** matches the lookup word for word, in both Bibles; one that is not found prints its reference only.
- **Refused:** a book in review, a book with one unapproved page, a page number that is not there, a missing file, a file that is not a picture.
- **The title:** top and bottom change different parts of the picture; with no title the PNG is the art, byte for byte; the shortest and longest titles stay inside the edge.
- **File names:** quotes, slashes, a very long title, one with nothing usable in it.
- **Letters:** an emoji in a title or a page crashes nothing; every character in both Bibles is in the fonts.
- **Nothing private:** the owner's id and the file keys are in no file.
- **Size:** a 14 page book with large, detailed made-up pictures stays under 25 MB.

## 11. The terminal stage

On top of the shared steps. There is no browser walk, since the item has no screen.

1. Run the script and open every file. Look at the PDF in the browser's viewer and in one other.
2. The engineer prints one story page and the cover at real size on A4, and judges the words, the picture, and the margins. If the printer has a Booklet setting, print the whole sample that way too.
3. Look at the cover with the title at the top and at the bottom.
4. Open the PDF and one picture on a real phone.
5. Put the sample's pictures in the dev bucket with the real keys, make the PDF from there, then remove what was put there.
6. A throwaway route in a real build of the creator app (`next build`, `next start`), not committed, streams the PDF. Write down the `next.config` lines it needed, the time it took, and the size.

## 12. Left to the builder

- The files inside `export/`, the exact names, and the steps by which text shrinks.
- The JPEG quality, the shade behind the title, and the space between parts, inside the rules above.
- How the tests check the edges of what was drawn.
- If PDFKit or `@napi-rs/canvas` cannot do what is written here, `@react-pdf/renderer` or `sharp` may take its place. Say so in the handoff file.
