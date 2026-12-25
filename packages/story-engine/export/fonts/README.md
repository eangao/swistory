# Fonts for downloads

The fonts of the look, for the PDF and the cover title, which PDFKit and canvas draw on the server.

| File | Font | Weight | Used for |
|---|---|---|---|
| `baloo-2-latin-700-normal.woff` | Baloo 2 | 700 | the title, "The End", headings |
| `nunito-latin-400-normal.woff` | Nunito | 400 | the words |
| `nunito-latin-700-normal.woff` | Nunito | 700 | bold words |

All three are the Latin subset, upright only, static, from the Fontsource packages `@fontsource/baloo-2` and `@fontsource/nunito`, version 5.3.1. Both fonts are under the SIL Open Font License 1.1; the licence texts sit beside them and must stay with the files.

They are `.woff`, not `.woff2`: PDFKit reads a static `.woff` and throws on the `.woff2`.

`font-files.ts` holds the same three files as base64 text, so a server or a worker bundle always has them, and the letters all three have. After changing a font file, write it again from the repo root:

```bash
npx tsx packages/story-engine/export/fonts/write-fonts.ts
```

A language that needs letters outside Latin needs its subset added here first.
