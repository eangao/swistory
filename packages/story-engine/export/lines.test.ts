import { breakLines, evenLines, firstThatFits } from "./lines";

const measure = (text: string) => [...text].length;

describe("breakLines", () => {
  it("breaks at spaces", () => {
    expect(breakLines("the lost sheep", 8, measure)).toEqual({ lines: ["the lost", "sheep"], brokeWord: false });
  });

  it("never breaks at a space that never breaks, or after a hyphen", () => {
    expect(breakLines("a lost\u00A0sheep", 10, measure).lines).toEqual(["a", "lost\u00A0sheep"]);
    expect(breakLines("a well-known", 8, measure).lines).toEqual(["a", "well-kno", "wn"]);
  });

  it("keeps typed breaks and blank lines", () => {
    expect(breakLines("one\n\ntwo", 9, measure)).toEqual({ lines: ["one", "", "two"], brokeWord: false });
  });

  it("breaks a word longer than the line, and says so", () => {
    expect(breakLines("a abcdefghij b", 4, measure)).toEqual({ lines: ["a", "abcd", "efgh", "ij b"], brokeWord: true });
  });

  it("never parts a letter from its mark", () => {
    expect(breakLines("aq\u0301", 2, measure).lines).toEqual(["a", "q\u0301"]);
  });

  it("puts at least one letter on a line, so it never loops", () => {
    expect(breakLines("ab", 0.5, measure)).toEqual({ lines: ["a", "b"], brokeWord: true });
  });

  it("gives no lines for no words", () => {
    expect(breakLines("", 5, measure)).toEqual({ lines: [], brokeWord: false });
  });
});

describe("evenLines", () => {
  it("evens out the same number of lines", () => {
    expect(evenLines("the shepherd and the one lost sheep", 30, measure)).toEqual([
      "the shepherd and",
      "the one lost sheep",
    ]);
  });

  it("leaves one line, and lines with a broken word, as they are", () => {
    expect(evenLines("lost sheep", 30, measure)).toEqual(["lost sheep"]);
    expect(evenLines("a abcdefghij b", 4, measure)).toEqual(["a", "abcd", "efgh", "ij b"]);
    expect(evenLines("", 4, measure)).toEqual([]);
  });
});

describe("firstThatFits", () => {
  const fitting = (fits: (size: number) => boolean, brokeWord: (size: number) => boolean) => (size: number) => ({
    fits: fits(size),
    brokeWord: brokeWord(size),
    result: `at ${size}`,
  });

  it("takes the start size when that fits with no word broken", () => {
    const layOut = fitting(
      () => true,
      () => false,
    );
    expect(firstThatFits(20, layOut, 14)).toEqual({ size: 20, result: "at 20" });
  });

  it("steps down by 4% to a readable size that breaks no word, before breaking one", () => {
    const layOut = fitting(
      () => true,
      (size) => size > 17,
    );
    expect(firstThatFits(20, layOut, 14).size).toBe(20 * 0.96 ** 4);
  });

  it("starts again and breaks words when no readable size keeps them whole", () => {
    const layOut = fitting(
      (size) => size <= 19,
      (size) => size >= 14,
    );
    expect(firstThatFits(20, layOut, 14).size).toBe(20 * 0.96 ** 2);
  });

  it("goes below the readable size when nothing else fits", () => {
    const layOut = fitting(
      (size) => size < 1,
      () => true,
    );
    const { size } = firstThatFits(20, layOut, 14);
    expect(size).toBeLessThan(1);
    expect(size).toBeGreaterThanOrEqual(0.96);
  });
});
