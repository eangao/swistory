import { readUsfm } from "./read-usfm";

// Plain words, not Bible text: each test is about one rule of the format.
const book = (...lines: string[]) => ["\\id GEN made up", ...lines].join("\n");
const verses = (...lines: string[]) => readUsfm(book("\\c 1", "\\p", ...lines)).chapters[0];

describe("readUsfm", () => {
  it("reads the id, the chapters and the verses, past a BOM and the header lines", () => {
    const usfm = [
      "\uFEFF\\id GEN made up  ",
      "\\ide UTF-8",
      "\\h Hens",
      "\\toc1 The Hens  ",
      "\\toc2 Hens",
      "\\toc3 Hn",
      "\\mt3 The",
      "\\mt2 Book of",
      "\\mt1 Hens",
      "\\c 1  ",
      "\\p",
      "\\v 1 red hen  ",
      "\\v 2 blue hen",
      "\\c 2",
      "\\p",
      "\\v 1 old hen",
    ].join("\r\n");
    expect(readUsfm(usfm)).toEqual({ id: "GEN", chapters: [["red hen", "blue hen"], ["old hen"]] });
  });

  it("keeps the word of a \\w mark and drops from the bar on", () => {
    expect(verses('\\v 1 \\w red|strong="H1"\\w* \\+w hen|strong="H2"\\+w*, sat')).toEqual(["red hen, sat"]);
  });

  it("leaves nothing in place of a closing mark", () => {
    expect(verses("\\v 1 the \\nd Red\\nd*, hen")).toEqual(["the Red, hen"]);
  });

  it("removes every character mark, nested or not", () => {
    expect(
      verses("\\v 1 \\wj  \\add \\+nd Red\\+nd*\\add* \\+add hen\\+add* \\tl sat\\tl* \\qs still\\qs* \\bk on\\bk*\\wj*"),
    ).toEqual(["Red hen sat still on"]);
  });

  it("removes footnotes and cross references and puts nothing there", () => {
    expect(
      verses("\\v 1 red\\f + \\fr 1:1 \\ft note \\+wh x\\+wh*\\f* hen\\x + \\xo 1:1 \\xt log\\x*, sat"),
    ).toEqual(["red hen, sat"]);
  });

  it("drops headings, titles and speakers whole", () => {
    const heading = '\\w top|strong="H1"\\w* \\tl of\\tl*';
    expect(
      verses(
        `\\d ${heading}`,
        "\\v 1 red hen",
        `\\s1 ${heading}`,
        `\\sp ${heading}`,
        `\\ms1 ${heading}`,
        `\\cl ${heading}`,
        `\\qa ${heading}`,
        "\\v 2 blue hen",
      ),
    ).toEqual(["red hen", "blue hen"]);
  });

  it("removes paragraph signs and square brackets", () => {
    expect(verses("\\v 1 ¶ The hen", "\\v 2 \\add [but] he\\add* sat")).toEqual(["The hen", "but he sat"]);
  });

  it("joins the lines of a verse with single spaces", () => {
    expect(
      verses(
        "\\v 1 red  ",
        "\\q1 hen  ",
        "\\q2 sat   ",
        "\\b  ",
        "\\p  ",
        "\\m on",
        "\\mi a",
        "\\li1 log",
        "\\pi1 in",
        "\\nb June",
      ),
    ).toEqual(["red hen sat on a log in June"]);
  });

  it("keeps a no-break space between two closing quotes", () => {
    expect(verses("\\v 1 ‘hen’\u00a0” sat")).toEqual(["‘hen’\u00a0” sat"]);
  });

  it("gives an empty verse for a number with only a footnote", () => {
    expect(verses("\\v 1 red", "\\v 2 \\f + \\fr 1:2 \\ft gone\\f*  ", "\\v 3 hen")).toEqual(["red", "", "hen"]);
  });

  it.each([
    ["an unknown mark that starts a line", ["\\zz hen"], /\\zz.*GEN 1:1/],
    ["an unknown mark inside a line", ["\\q1 red \\zz hen\\zz*"], /\\zz.*GEN 1:1/],
    ["a line with no mark", ["hen"], /no mark.*GEN 1:1/],
    ["a verse number out of order", ["\\v 3 hen"], /verse 3.*GEN 1:1/],
    ["a verse number that is a range", ["\\v 2-3 hen"], /verse 2-3.*GEN 1:1/],
    ["a chapter out of order", ["\\c 3"], /chapter 3.*GEN 1:1/],
    ["words in a chapter before its first verse", ["\\c 2", "\\p hen"], /before.*first verse.*GEN 2\b/],
    ["a verse on a line that is dropped", ["\\d hen \\v 2 sat"], /verse on a \\d line.*GEN 1:1/],
    ["a header line after the first chapter", ["\\mt1 hen"], /\\mt1.*GEN 1:1/],
  ])("throws on %s, naming the place", (_name, lines, message) => {
    expect(() => verses("\\v 1 red", ...lines)).toThrow(message);
  });

  it("throws on words before the first chapter", () => {
    expect(() => readUsfm(book("\\p hen", "\\c 1"))).toThrow(/before.*first verse.*GEN/);
  });

  it("throws on a file with no id", () => {
    expect(() => readUsfm("\\c 1\n\\v 1 hen")).toThrow(/\\id/);
  });
});
