import { firstWords } from "./first-words";

describe("the first words of a text", () => {
  it("leaves a text that fits as it is, with no dots", () => {
    expect(firstWords("A lost sheep", 12)).toBe("A lost sheep");
  });

  it("makes every run of white space a single space", () => {
    expect(firstWords("  A lost\n\n sheep\t ", 80)).toBe("A lost sheep");
  });

  it("cuts at the end of a word, never longer than asked, dots included", () => {
    expect(firstWords("A lost sheep is found", 16)).toBe("A lost sheep...");
    expect(firstWords("A lost sheep is found", 15)).toBe("A lost sheep...");
    expect(firstWords("A lost sheep is found", 14)).toBe("A lost...");
  });

  it("cuts inside a single word that is too long", () => {
    expect(firstWords("Supercalifragilistic", 10)).toBe("Superca...");
  });

  it("never cuts a character in half", () => {
    expect(firstWords("abcdef\u{1F600}ghijkl", 10)).toBe("abcdef...");
  });
});
