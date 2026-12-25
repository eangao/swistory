import { shepherd } from "./test-books";
import { litWordAt, matchWords, toPieces, type WordStart } from "./words";

const timings = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ text: `w${index}`, startMs: index * 100 }));

describe("toPieces", () => {
  const text = "One day,  one\nsheep.";

  it("gives the text back when the pieces are joined", () => {
    expect(toPieces(text).map((piece) => piece.text).join("")).toBe(text);
  });

  it("numbers the words and not the spaces between them", () => {
    const words = toPieces(text).filter((piece) => piece.word !== null);
    expect(words).toEqual([
      { text: "One", word: 0 },
      { text: "day,", word: 1 },
      { text: "one", word: 2 },
      { text: "sheep.", word: 3 },
    ]);
  });
});

describe("matchWords", () => {
  it("matches every page of the sample story, one start per word", async () => {
    const { pages } = await shepherd();
    for (const page of pages) {
      const spoken = page.narration!.words;
      const words = toPieces(page.text).filter((piece) => piece.word !== null);
      expect(matchWords(page.text, spoken)).toEqual(
        words.map((_, index) => ({ word: index, startMs: spoken[index]!.startMs })),
      );
    }
  });

  it("steps over a mark that stands alone and is not spoken", () => {
    expect(matchWords("He ran — fast.", timings(3))?.map((start) => start.word)).toEqual([0, 1, 3]);
  });

  it("lights a mark that stands alone when the voice has a timing for it", () => {
    expect(matchWords("He ran — fast.", timings(4))?.map((start) => start.word)).toEqual([0, 1, 2, 3]);
  });

  it("leaves a mark that stands alone out of the timings too", () => {
    const spoken = [
      { text: "He", startMs: 0 },
      { text: "ran", startMs: 100 },
      { text: "—", startMs: 200 },
      { text: "fast.", startMs: 300 },
    ];
    expect(matchWords("He ran fast.", spoken)).toEqual([
      { word: 0, startMs: 0 },
      { word: 1, startMs: 100 },
      { word: 2, startMs: 300 },
    ]);
  });

  it.each([
    ["one timing too few", 2],
    ["one timing too many", 4],
    ["no timings", 0],
  ])("matches nothing with %s", (_, count) => {
    expect(matchWords("He ran fast.", timings(count))).toBeNull();
  });
});

describe("litWordAt", () => {
  const starts: WordStart[] = [
    { word: 0, startMs: 100 },
    { word: 1, startMs: 500 },
    { word: 3, startMs: 900 },
  ];

  it.each([
    [0, null],
    [100, 0],
    [499, 0],
    [500, 1],
    [5000, 3],
  ])("at %i ms lights %s", (ms, word) => {
    expect(litWordAt(starts, ms)).toBe(word);
  });
});
