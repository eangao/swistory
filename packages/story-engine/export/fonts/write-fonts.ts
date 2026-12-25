// Writes font-files.ts from the three .woff files beside it. From the repo root:
//   npx tsx packages/story-engine/export/fonts/write-fonts.ts
// The fonts travel as source text, so a server or a worker bundle always has them.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { create } from "fontkit";

const FILES = {
  title: "baloo-2-latin-700-normal.woff",
  words: "nunito-latin-400-normal.woff",
  wordsBold: "nunito-latin-700-normal.woff",
};

// Control characters and the byte order mark: a font may list them, but none is a letter to draw.
const isControl = (code: number) => code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0xfeff;

function lettersOf(bytes: Buffer): Set<number> {
  const font = create(bytes);
  if (!("characterSet" in font)) throw new Error("expected one font in the file, not a collection");
  return new Set(font.characterSet);
}

// Runs of code points that follow each other, as [from, to].
function ranges(codes: number[]): [number, number][] {
  const found: [number, number][] = [];
  for (const code of codes) {
    const last = found.at(-1);
    if (last && code === last[1] + 1) last[1] = code;
    else found.push([code, code]);
  }
  return found;
}

export async function fontFilesSource(): Promise<string> {
  const fonts = Object.entries(FILES).map(([key, file]) => {
    const bytes = readFileSync(new URL(file, import.meta.url));
    return { key, bytes, letters: lettersOf(bytes) };
  });
  // Only what all three have, so a word can be drawn in any of them.
  const [first, ...others] = fonts.map((font) => font.letters);
  const shared = [...(first ?? [])]
    .filter((code) => !isControl(code) && others.every((letters) => letters.has(code)))
    .sort((a, b) => a - b);

  return [
    "// Written by fonts/write-fonts.ts. Do not edit.",
    "",
    "/** The .woff files as base64. */",
    "export const FONT_FILES = {",
    ...fonts.map(({ key, bytes }) => `  ${key}: "${bytes.toString("base64")}",`),
    "};",
    "",
    "/** The code points every one of the three fonts has, inclusive, in order. */",
    "export const LETTER_RANGES: [from: number, to: number][] = [",
    ...ranges(shared).map(([from, to]) => `  [${from}, ${to}],`),
    "];",
    "",
  ].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("font-files.ts", import.meta.url), await fontFilesSource());
  console.log("Wrote export/fonts/font-files.ts.");
}
