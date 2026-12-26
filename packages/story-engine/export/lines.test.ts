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

  it("breaks words joined by such spaces only when they do not fit a line together", () => {
    // As a page pasted from the web can be: every space is one that never breaks.
    expect(breakLines("he\u00A0cared\u00A0for\u00A0every\u00A0one", 9, measure)).toEqual({
      lines: ["he cared", "for every", "one"],
      brokeWord: false,
    });
    // Its first words go on the line that is there already.
    expect(breakLines("so he\u00A0cared\u00A0for", 9, measure).lines).toEqual(["so he", "cared for"]);
  });

  it("cuts only the word that is too long itself among joined words", () => {
    expect(breakLines("a\u00A0abcdefghij\u00A0b", 4, measure)).toEqual({
      lines: ["a", "abcd", "efgh", "ij b"],
      brokeWord: true,
    });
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

  it("cuts a long word at the last letter that fits, without measuring its way there letter by letter", () => {
    // A word that never repeats, always the same. Letters of many widths, some pairs closer together.
    let seed = 7;
    const word = Array.from({ length: 1500 }, () => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return String.fromCharCode(97 + ((seed >> 16) % 26));
    }).join("");
    const widthOf = (text: string) =>
      [...text].reduce((width, letter, at) => {
        const code = letter.charCodeAt(0);
        const closer = at > 0 && (code + text.charCodeAt(at - 1)) % 5 === 0 ? 0.1 : 0;
        return width + 0.3 + (code % 7) / 10 - closer;
      }, 0);
    let measured = 0;
    const { lines, brokeWord } = breakLines(word, 40, (text) => {
      measured += 1;
      return widthOf(text);
    });

    expect(brokeWord).toBe(true);
    expect(lines.join("")).toBe(word);
    expect(lines.length).toBeGreaterThan(15);
    lines.forEach((line, at) => {
      expect(widthOf(line)).toBeLessThanOrEqual(40);
      const next = lines[at + 1];
      if (next) expect(widthOf(line + next[0])).toBeGreaterThan(40);
    });
    // One by one it is once for each of the 1500 letters.
    expect(measured).toBeLessThan(500);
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

  it("keeps joined words together when they fit a line, and evens them out when they do not", () => {
    // Evener would be "go to the" and "little lost sheep", but that parts them.
    expect(evenLines("go to the\u00A0little\u00A0lost\u00A0sheep", 22, measure)).toEqual([
      "go to",
      "the\u00A0little\u00A0lost\u00A0sheep",
    ]);
    expect(evenLines("the shepherd and the one lost sheep".replaceAll(" ", "\u00A0"), 30, measure)).toEqual([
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

  it("lays out no size twice", () => {
    const sizes: number[] = [];
    const layOut = fitting(
      (size) => size < 5,
      () => true,
    );
    firstThatFits(
      20,
      (size) => {
        sizes.push(size);
        return layOut(size);
      },
      14,
    );
    expect(sizes.at(-1)).toBeLessThan(5);
    expect(new Set(sizes).size).toBe(sizes.length);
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
