import type { Translation } from "../contract";
import { BOOKS } from "./books";
import { lookUpPassage } from "./look-up";
import { parseReference, verseName } from "./parse-reference";
import { loadBook } from "./text/load";

const TRANSLATIONS: Translation[] = ["web", "kjv"];
// Reads a whole Bible, which runs past the default five seconds on a busy computer.
const WHOLE_BIBLE = { timeout: 30_000 };

// One expect for each Bible: an expect for each of 31,000 verses is slow.
it.each(TRANSLATIONS)("every verse of the %s resolves from its own tidy form", WHOLE_BIBLE, async (translation) => {
  const failures: string[] = [];
  let looked = 0;
  for (const book of BOOKS) {
    const chapters = (await loadBook[translation][book.id]()).default;
    for (const [c, verses] of chapters.entries()) {
      for (const [v, text] of verses.entries()) {
        if (!text) continue;
        looked++;
        const name = verseName(book.id, c + 1, v + 1);
        const answer = await lookUpPassage(name, translation);
        const parsed = parseReference(name);
        const place = { chapter: c + 1, verse: v + 1 };
        const same =
          answer.found &&
          answer.reference === name &&
          answer.text === text &&
          parsed.readable &&
          parsed.reference === name &&
          JSON.stringify(parsed.passages) === JSON.stringify([{ book: book.id, from: place, to: place }]);
        if (!same) failures.push(name);
      }
    }
  }
  expect(failures).toEqual([]);
  expect(looked).toBeGreaterThan(31_000);
});

it.each(TRANSLATIONS)("every whole chapter and book name of the %s reads back", async (translation) => {
  const failures: string[] = [];
  for (const book of BOOKS) {
    const chapters = (await loadBook[translation][book.id]()).default;
    const names: [name: string, chapter: number | null][] = [[book.name, null]];
    // A book of one chapter has no name for its chapter: "Jude 1" is its first verse.
    if (!book.oneChapter) {
      const word = book.id === "PSA" ? "Psalm" : book.name;
      names.push(...chapters.map((_, c) => [`${word} ${c + 1}`, c + 1] as [string, number]));
    }
    for (const [name, chapter] of names) {
      const parsed = parseReference(name);
      const place = chapter === null ? null : { chapter, verse: null };
      const same =
        parsed.readable &&
        parsed.reference === name &&
        JSON.stringify(parsed.passages) === JSON.stringify([{ book: book.id, from: place, to: place }]);
      if (!same) failures.push(name);
    }
  }
  expect(failures).toEqual([]);
});
