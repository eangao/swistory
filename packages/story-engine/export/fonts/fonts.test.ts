import { readdirSync, readFileSync } from "node:fs";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import PDFDocument from "pdfkit";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { FONT_FILES, LETTER_RANGES } from "./font-files";
import { fontFilesSource } from "./write-fonts";

const FONTS = [
  { base64: FONT_FILES.title, postScript: "Baloo2-Bold" },
  { base64: FONT_FILES.words, postScript: "Nunito-Regular" },
  { base64: FONT_FILES.wordsBold, postScript: "Nunito-Bold" },
];

const inFonts = (letter: string) => {
  const code = letter.codePointAt(0) as number;
  return LETTER_RANGES.some(([from, to]) => code >= from && code <= to);
};

function write(font: Buffer, words: string): Promise<Buffer> {
  // The types ask for a font name here; PDFKit reads a Buffer too.
  const doc = new PDFDocument({ font: font as unknown as string });
  const parts: Buffer[] = [];
  return new Promise((resolve, reject) => {
    doc.on("data", (part: Buffer) => parts.push(part));
    doc.on("end", () => resolve(Buffer.concat(parts)));
    doc.on("error", reject);
    doc.text(words);
    doc.end();
  });
}

async function readWords(pdf: Buffer): Promise<string> {
  const loading = getDocument({ data: new Uint8Array(pdf) });
  const page = await (await loading.promise).getPage(1);
  const { items } = await page.getTextContent();
  const words = items.map((item) => ("str" in item ? item.str : "")).join("");
  await loading.destroy();
  return words;
}

it("the source file holds the font files, letter for letter", async () => {
  const written = readFileSync(new URL("font-files.ts", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  expect(written).toBe(await fontFilesSource());
});

it("PDFKit embeds each font", async () => {
  for (const { base64, postScript } of FONTS) {
    const pdf = await write(Buffer.from(base64, "base64"), "Baa baa “first” ñ");
    expect(await readWords(pdf)).toBe("Baa baa “first” ñ");
    const raw = pdf.toString("latin1");
    expect(raw).toContain(postScript);
    expect(raw).not.toContain("Helvetica");
  }
});

it("canvas draws with each font", () => {
  const context = createCanvas(10, 10).getContext("2d");
  const width = (family: string) => {
    context.font = `100px "${family}"`;
    return context.measureText("Baa baa").width;
  };
  const without = width("no-such-family");
  const widths = FONTS.map(({ base64, postScript }) => {
    const name = `test-${postScript}`;
    expect(GlobalFonts.register(Buffer.from(base64, "base64"), name)).toBeTruthy();
    return width(name);
  });
  expect(new Set(widths).size).toBe(3);
  expect(widths).not.toContain(without);
});

it("every character of both Bibles is in the fonts", () => {
  const characters = new Set<string>();
  for (const version of ["web", "kjv"]) {
    const folder = new URL(`../../bible/text/${version}/`, import.meta.url);
    for (const name of readdirSync(folder).filter((file) => file.endsWith(".json"))) {
      const chapters = JSON.parse(readFileSync(new URL(name, folder), "utf8")) as string[][];
      for (const verse of chapters.flat()) for (const letter of verse) characters.add(letter);
    }
  }
  expect(characters.size).toBeGreaterThan(50);
  expect([...characters].filter((letter) => !inFonts(letter))).toEqual([]);
});

it("has the letters names need, and no emoji", () => {
  expect([..."ñÑáéíóúüç‘’“”–—…•·"].filter((letter) => !inFonts(letter))).toEqual([]);
  expect(inFonts("😀")).toBe(false);
});
