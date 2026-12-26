import { readdirSync, readFileSync } from "node:fs";
import { drawableLine, drawableText } from "./letters";

// Reads both whole Bibles, which runs past the default five seconds on a busy computer.
const WHOLE_BIBLE = { timeout: 30_000 };

describe("drawableText", () => {
  it("joins a letter typed as two characters and leaves out what the fonts do not have", () => {
    expect(drawableText("Sen\u0303or \u{1F411}Pepe\u{1F468}\u200D\u{1F469}!")).toBe("Señor Pepe!");
    expect(drawableText("羊\u{1F411}")).toBe("");
    expect(drawableText("\uD83D")).toBe(""); // half an emoji
  });

  it("keeps typed line breaks, but no more than one blank line", () => {
    expect(drawableText("one\r\ntwo\rthree\u2028four")).toBe("one\ntwo\nthree\nfour");
    expect(drawableText("a\n\n\n\n\nb\n")).toBe("a\n\nb");
    expect(drawableText("a\n \u{1F411} \n\t\nb")).toBe("a\n\nb");
  });

  it("counts a line of only white space as blank, also a space that never breaks", () => {
    expect(drawableText("a\n\u00A0\n\u00A0\n\u00A0\nb")).toBe("a\n\nb");
    expect(drawableText("a\n \u00A0 \n\u2009\n \n\u00A0b")).toBe("a\n\n\u00A0b");
  });

  it("makes one space of many, of a tab, and of a space the fonts do not have", () => {
    expect(drawableText("a\t b   c \n d")).toBe("a b c\nd");
    expect(drawableText("a\u202Fb")).toBe("a b");
    expect(drawableText("a \u{1F411} b")).toBe("a b");
  });

  it("keeps a space that never breaks", () => {
    expect(drawableText("a\u00A0b")).toBe("a\u00A0b");
  });

  it("draws the hyphens the fonts do not have as a plain one, and drops invisible characters", () => {
    expect(drawableText("well\u2010known, well\u2011known")).toBe("well-known, well-known");
    expect(drawableText("she\u00ADpherd\u200B \u200Fsheep\uFEFF")).toBe("shepherd sheep");
  });

  it("keeps at most two marks on a letter, so they never pile up", () => {
    expect(drawableText(`q${"\u0301".repeat(1499)}s`)).toBe("q\u0301\u0301s");
    expect(drawableText("q\u0301\u0303s")).toBe("q\u0301\u0303s");
  });

  it("leaves out a mark with no letter to stand on", () => {
    expect(drawableText("\u0301a")).toBe("a");
    expect(drawableText("a \u0301b")).toBe("a b");
    expect(drawableText("a\n\u0301b")).toBe("a\nb");
    expect(drawableText("a\u00A0\u0301b")).toBe("a\u00A0b");
  });

  it("leaves out a letter's marks with the letter", () => {
    expect(drawableText("a\u7F8A\u0301b")).toBe("ab");
  });

  it("draws every slash as the plain one: the fraction slash leans far out of its place", () => {
    expect(drawableText("1\u20442 and 1\u22152")).toBe("1/2 and 1/2");
  });

  it("changes no word of either Bible", WHOLE_BIBLE, () => {
    const changed: string[] = [];
    let verses = 0;
    const even = (text: string) => text.replace(/\s+/g, " ").trim();
    for (const version of ["web", "kjv"]) {
      const folder = new URL(`../bible/text/${version}/`, import.meta.url);
      for (const name of readdirSync(folder).filter((file) => file.endsWith(".json"))) {
        const chapters = JSON.parse(readFileSync(new URL(name, folder), "utf8")) as string[][];
        for (const verse of chapters.flat()) {
          verses += 1;
          if (even(drawableText(verse)) !== even(verse)) changed.push(`${version} ${name}: ${verse}`);
        }
      }
    }
    expect(verses).toBeGreaterThan(60_000);
    expect(changed).toEqual([]);
  });
});

describe("drawableLine", () => {
  it("puts it all on one line", () => {
    expect(drawableLine(" The\nLost  Sheep ")).toBe("The Lost Sheep");
    expect(drawableLine("a\n\n\nb")).toBe("a b");
  });
});
