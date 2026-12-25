import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative, sep } from "node:path";
import type { Translation } from "../../contract";
import { BOOKS } from "../books";
import { loadBook } from "../text/load";
import { makeText, SOURCES } from "./make-text";

const TRANSLATIONS: Translation[] = ["web", "kjv"];
// Reads both whole Bibles, which runs past the default five seconds on a busy computer.
const WHOLE_BIBLE = { timeout: 30_000 };
const zip = (translation: Translation) =>
  readFileSync(new URL(`../source/${SOURCES[translation].zip}`, import.meta.url));
const textFolder = fileURLToPath(new URL("../text/", import.meta.url));

const made = makeText({ web: zip("web"), kjv: zip("kjv") });
const counts = JSON.parse(made.get("verse-counts.json")!) as {
  chapters: Record<string, number[]>;
  absent: Record<Translation, Record<string, Record<string, number[]>>>;
};

type Verse = { at: string; text: string };

/** Every verse number of a translation: those the made files hold. */
function allVerses(translation: Translation): Verse[] {
  return BOOKS.flatMap((book) => {
    const chapters = JSON.parse(made.get(`${translation}/${book.id}.json`)!) as string[][];
    return chapters.flatMap((verses, c) =>
      verses.map((text, v) => ({ at: `${book.name} ${c + 1}:${v + 1}`, text })),
    );
  });
}

const verses = { web: allVerses("web"), kjv: allVerses("kjv") };

describe("the sources", () => {
  it.each(TRANSLATIONS)("%s is the zip the design checked", (translation) => {
    expect(createHash("sha256").update(zip(translation)).digest("hex")).toBe(SOURCES[translation].sha256);
  });

  it("names the two fingerprints", () => {
    expect(SOURCES).toEqual({
      web: { zip: "engwebp_usfm.zip", sha256: "0f08bed55ed9806c0f49390f824f5b6a05ce9b3de9546c39a190e7fd406b4a10" },
      kjv: { zip: "eng-kjv2006_usfm.zip", sha256: "78f16ccdd16a03866285e103a0bb147480efaab6466d345e6de26a6cf0486d92" },
    });
  });
});

describe("the committed text", () => {
  function filesIn(folder: string): string[] {
    return readdirSync(folder).flatMap((name) => {
      const path = join(folder, name);
      return statSync(path).isDirectory() ? filesIn(path) : [relative(textFolder, path).split(sep).join("/")];
    });
  }

  it("has every made file and no other", () => {
    expect(filesIn(textFolder).sort()).toEqual([...made.keys()].sort());
    expect(made.size).toBe(66 * 2 + 2);
  });

  it("is what the script makes from the zips", () => {
    const different = [...made].filter(
      ([path, content]) => readFileSync(join(textFolder, path), "utf8").replace(/\r\n/g, "\n") !== content,
    );
    expect(different.map(([path]) => path)).toEqual([]);
  });

  it("imports each book's own file", WHOLE_BIBLE, async () => {
    for (const translation of TRANSLATIONS) {
      expect(Object.keys(loadBook[translation])).toEqual(BOOKS.map((book) => book.id));
      for (const book of BOOKS) {
        const { default: chapters } = await loadBook[translation][book.id]();
        expect(JSON.stringify(chapters)).toBe(JSON.stringify(JSON.parse(made.get(`${translation}/${book.id}.json`)!)));
      }
    }
  });
});

describe("the text", () => {
  it("has the checked counts", () => {
    expect(verses.web).toHaveLength(31_103);
    expect(verses.kjv).toHaveLength(31_102);
    expect(Object.keys(counts.chapters)).toEqual(BOOKS.map((book) => book.id));
    for (const translation of TRANSLATIONS) {
      const chapters = BOOKS.map((book) => JSON.parse(made.get(`${translation}/${book.id}.json`)!) as string[][]);
      expect(chapters.flat()).toHaveLength(1_189);
    }
  });

  it("counts each chapter as the longer of the two Bibles", () => {
    for (const book of BOOKS) {
      const [web, kjv] = TRANSLATIONS.map(
        (translation) => JSON.parse(made.get(`${translation}/${book.id}.json`)!) as string[][],
      );
      expect(counts.chapters[book.id]).toEqual(web!.map((chapter, c) => Math.max(chapter.length, kjv![c]!.length)));
    }
  });

  it.each(TRANSLATIONS)("%s has no mark left and no stray space", (translation) => {
    const bad = verses[translation].filter(({ text }) => /[\\|¶[\]]| {2}|^\s|\s$/.test(text));
    expect(bad).toEqual([]);
  });

  it.each([
    ["web", ["John 5:11 U+a0", "Acts 20:35 U+a0", "Acts 22:21 U+a0"]],
    ["kjv", []],
  ] as const)("%s has no space before punctuation but the no-break spaces", (translation, expected) => {
    const found = verses[translation].flatMap(({ at, text }) =>
      [...text.matchAll(/\s(?=[,.;:?!’”])/g)].map(([space]) => `${at} U+${space.charCodeAt(0).toString(16)}`),
    );
    expect(found).toEqual(expected);
  });

  it("has a number with no words only where the source has one", () => {
    const empty = (translation: Translation) => verses[translation].filter((v) => v.text === "").map((v) => v.at);
    expect(empty("web")).toEqual(["Luke 17:36", "Acts 8:37", "Acts 15:34", "Acts 24:7", "Romans 16:25"]);
    expect(empty("kjv")).toEqual([]);
  });

  it("lists the verses absent from each translation", () => {
    expect(counts.absent).toEqual({
      web: { LUK: { "17": [36] }, ACT: { "8": [37], "15": [34], "24": [7] }, ROM: { "16": [25, 26, 27] } },
      kjv: { ROM: { "14": [24, 25, 26] } },
    });
  });

  it.each(TRANSLATIONS)("%s keeps Selah and LORD", (translation) => {
    const texts = verses[translation].map((v) => v.text);
    expect(texts.some((text) => text.includes("Selah"))).toBe(true);
    expect(texts.some((text) => text.includes("LORD"))).toBe(true);
  });

  // Copied by hand from the raw USFM of the two zips, not from the script's output.
  it.each([
    ["web", "Genesis 1:1", "In the beginning, God created the heavens and the earth."],
    ["web", "Psalms 3:1", "LORD, how my adversaries have increased! Many are those who rise up against me."],
    ["web", "Psalms 23:1", "The LORD is my shepherd; I shall lack nothing."],
    [
      "web",
      "Luke 15:4",
      "“Which of you men, if you had one hundred sheep and lost one of them, wouldn’t leave the ninety-nine in the wilderness and go after the one that was lost, until he found it?",
    ],
    [
      "web",
      "John 3:16",
      "For God so loved the world, that he gave his only born Son, that whoever believes in him should not perish, but have eternal life.",
    ],
    [
      "web",
      "1 John 2:23",
      "Whoever denies the Son doesn’t have the Father. He who confesses the Son has the Father also.",
    ],
    [
      "web",
      "3 John 1:14",
      "but I hope to see you soon. Then we will speak face to face. Peace be to you. The friends greet you. Greet the friends by name.",
    ],
    ["kjv", "Genesis 1:1", "In the beginning God created the heaven and the earth."],
    ["kjv", "Psalms 3:1", "LORD, how are they increased that trouble me! many are they that rise up against me."],
    ["kjv", "Psalms 23:1", "The LORD is my shepherd; I shall not want."],
    [
      "kjv",
      "Luke 15:4",
      "What man of you, having an hundred sheep, if he lose one of them, doth not leave the ninety and nine in the wilderness, and go after that which is lost, until he find it?",
    ],
    [
      "kjv",
      "John 3:16",
      "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.",
    ],
    [
      "kjv",
      "1 John 2:23",
      "Whosoever denieth the Son, the same hath not the Father: but he that acknowledgeth the Son hath the Father also.",
    ],
    [
      "kjv",
      "3 John 1:14",
      "But I trust I shall shortly see thee, and we shall speak face to face. Peace be to thee. Our friends salute thee. Greet the friends by name.",
    ],
  ] as const)("%s %s reads as the source", (translation, at, text) => {
    expect(verses[translation].find((v) => v.at === at)?.text).toBe(text);
  });
});
