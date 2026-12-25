import { MAX_CHARACTERS } from "../contract/text";
import { BOOK_FORMS, BOOKS, findBook } from "./books";
import { MAX_REFERENCE, parseReference, verseName } from "./parse-reference";
import { findOtherVersion } from "./versions";

function read(written: string) {
  const parsed = parseReference(written);
  if (!parsed.readable) throw new Error(`${written}: ${parsed.reason}`);
  return parsed;
}

function reason(written: string) {
  const parsed = parseReference(written);
  return parsed.readable ? `read as ${parsed.reference}` : parsed.reason;
}

const TIDY: [written: string, tidy: string][] = [
  ["Luke 15:3-7", "Luke 15:3-7"],
  ["luke  15 : 3 – 7", "Luke 15:3-7"],
  ["Lk 15:3-7", "Luke 15:3-7"],
  ["LUKE\u00a015:3-7", "Luke 15:3-7"],
  ["Luke\n15:3-7", "Luke 15:3-7"],
  ["  Luke 15:3\u00a0-\u00a07  ", "Luke 15:3-7"],
  ["John 3:16", "John 3:16"],
  ["Jn 3:16", "John 3:16"],
  ["Psalm 23", "Psalm 23"],
  ["Genesis 6-9", "Genesis 6-9"],
  ["Jonah", "Jonah"],
  ["Genesis 6:9-9:17", "Genesis 6:9-9:17"],
  ["Luke 15:3-7, 11-32", "Luke 15:3-7, 11-32"],
  ["Luke 15:3-7; 15:11-32", "Luke 15:3-7, 11-32"],
  ["Luke 15:11-32; 15:3-7", "Luke 15:11-32; 15:3-7"],
  ["Luke 2:1-20; Matthew 2:1-12", "Luke 2:1-20; Matthew 2:1-12"],
  ["Genesis 37; 39-45", "Genesis 37; 39-45"],
  ["Proverbs 3:5, 6", "Proverbs 3:5-6"],
  ["Proverbs 3:5; 3:6", "Proverbs 3:5-6"],
  ["Genesis 37; 38", "Genesis 37-38"],
  ["Genesis 37; 38; 39", "Genesis 37-39"],
  ["Genesis 6:9-6:12", "Genesis 6:9-12"],
  ["Luke 15:3-3", "Luke 15:3"],
  ["Genesis 6-6", "Genesis 6"],
  ["Genesis 6:9-12; 7:1", "Genesis 6:9-12; 7:1"],
  ["Luke 15:3; 16", "Luke 15:3; 16"],
  ["Jude 3", "Jude 3"],
  ["Jude 1:3", "Jude 3"],
  ["Jude 1:3-5", "Jude 3-5"],
  ["Jude 3-5", "Jude 3-5"],
  ["Jude", "Jude"],
  ["Jude 3, 5", "Jude 3, 5"],
  ["Jude 3; 5", "Jude 3, 5"],
  ["Jude 3; 4", "Jude 3-4"],
  ["Jude 2:1", "Jude 2:1"],
  ["Philemon 1:6", "Philemon 6"],
  ["Jude 3; Jude", "Jude 3; Jude"],
  ["Jude; Jude 3", "Jude; 3"],
  ["Psalms 23:1", "Psalm 23:1"],
  ["Ps 23", "Psalm 23"],
  ["Psalm 1-3", "Psalms 1-3"],
  ["Psalms", "Psalms"],
  ["Psalm", "Psalms"],
  ["Psalm 23; Psalm 25", "Psalm 23; 25"],
  ["Psalm 151", "Psalm 151"],
  ["1 Sam 17", "1 Samuel 17"],
  ["I Samuel 17", "1 Samuel 17"],
  ["1st Samuel 17", "1 Samuel 17"],
  ["First Samuel 17", "1 Samuel 17"],
  ["1Sam 17", "1 Samuel 17"],
  ["Gen. 1:1", "Genesis 1:1"],
  ["Gen.1:1", "Genesis 1:1"],
  ["Song of Songs 2:1", "Song of Solomon 2:1"],
  ["Rev 3:20", "Revelation 3:20"],
  ["1 John 2; 3 John", "1 John 2; 3 John"],
  ["Genesis 37; 1 John 4", "Genesis 37; 1 John 4"],
  // Real or not is the lookup's to say.
  ["Luke 99:1", "Luke 99:1"],
  ["Luke 0:1", "Luke 0:1"],
  ["Luke 15:0", "Luke 15:0"],
  ["Luke 15:1000", "Luke 15:1000"],
  ["Daniel 13", "Daniel 13"],
];

describe("parseReference", () => {
  it.each(TIDY)("reads %j as %j", (written, tidy) => {
    expect(read(written).reference).toBe(tidy);
  });

  it.each(TIDY)("reads the tidy form of %j back as itself", (written) => {
    const first = read(written);
    const again = read(first.reference);
    expect(again.reference).toBe(first.reference);
    expect(again.passages).toEqual(first.passages);
  });

  it("gives each unbroken run as a passage", () => {
    const passages = [
      { book: "LUK", from: { chapter: 15, verse: 3 }, to: { chapter: 15, verse: 7 } },
      { book: "LUK", from: { chapter: 15, verse: 11 }, to: { chapter: 15, verse: 32 } },
    ];
    expect(read("Luke 15:3-7, 11-32").passages).toEqual(passages);
    expect(read("Luke 15:3-7; 15:11-32").passages).toEqual(passages);
  });

  it("gives whole chapters no verse, and a whole book no chapter", () => {
    expect(read("Genesis 6-9").passages).toEqual([
      { book: "GEN", from: { chapter: 6, verse: null }, to: { chapter: 9, verse: null } },
    ]);
    expect(read("Jonah").passages).toEqual([{ book: "JON", from: null, to: null }]);
    expect(read("Jude 3").passages).toEqual([
      { book: "JUD", from: { chapter: 1, verse: 3 }, to: { chapter: 1, verse: 3 } },
    ]);
  });

  it.each([
    ["John 3:16 (NIV)", "NIV"],
    ["John 3:16 NIV", "NIV"],
    ["john 3:16 niv", "NIV"],
    ["John 3:16 (New International Version)", "NIV"],
    ["John 3:16 KJV", null],
    ["John 3:16 (WEB)", null],
    ["John 3:16 (King James Version)", null],
  ])("sets the version aside in %j", (written, otherVersion) => {
    expect(read(written)).toMatchObject({ reference: "John 3:16", otherVersion });
  });

  it.each([
    "",
    "   ",
    "the lost sheep",
    "Luke 15:7-3",
    "Genesis 9-6",
    "Genesis 9:17-6:9",
    "Luke 15:3a",
    "Luke 15:3ff",
    "Luke 15:",
    "Luke 15:3-",
    "Luke 15:3;",
    "Luke 15:3,",
    "15:3",
    "John 3.16",
    "Luke, 15",
    "Luke 15:11, 3",
    "Luke 15:3-7, 5-9",
    "Luke 15:3-7, 16:1",
    "Genesis 37, 39",
    "Genesis 6-9:17",
    "Genesis 6:9-9:17, 20",
    "Jud 3",
    "Corinthians 13",
    "John 3:16 (XYZ)",
    "Luke 123456789012345678901234567890:1",
  ])("cannot read %j", (written) => {
    expect(reason(written)).toBe("unreadable");
  });

  it("names a book that does not exist", () => {
    expect(reason("Dragons 3:1")).toBe("no_such_book");
    expect(reason("3 Samuel 1")).toBe("no_such_book");
    expect(parseReference("Dragons 3:1 NIV")).toEqual({ readable: false, reason: "no_such_book", otherVersion: "NIV" });
  });

  it("gives the reason of the first thing wrong", () => {
    expect(reason("Dragons 3:1; Tobit 1")).toBe("no_such_book");
    expect(reason("Tobit 1; Dragons 3:1")).toBe("not_in_our_bibles");
    expect(reason("Luke 15:3a; Dragons 3:1")).toBe("unreadable");
  });

  // Psalm 151 is in the design's list too, but it reads as a passage: the lookup answers it.
  it.each([
    "Tobit",
    "Tob",
    "Judith",
    "Jdt",
    "Wisdom",
    "Wisdom of Solomon",
    "Wis",
    "Sirach",
    "Sir",
    "Ecclesiasticus",
    "Ecclus",
    "Baruch",
    "Bar",
    "Letter of Jeremiah",
    "Epistle of Jeremiah",
    "Ep Jer",
    "1 Maccabees",
    "2 Maccabees",
    "3 Maccabees",
    "4 Maccabees",
    "1 Macc",
    "Maccabees",
    "1 Esdras",
    "2 Esdras",
    "3 Esdras",
    "4 Esdras",
    "Prayer of Manasseh",
    "Pr Man",
    "Susanna",
    "Sus",
    "Bel and the Dragon",
    "Bel",
    "Prayer of Azariah",
    "Pr Azar",
    "Song of the Three",
    "Song of the Three Young Men",
    "Additions to Daniel",
    "Additions to Esther",
    "1 Enoch",
    "Jubilees",
  ])("knows %s is not in our Bibles", (name) => {
    expect(reason(name)).toBe("not_in_our_bibles");
    expect(reason(`${name} 1:1`)).toBe("not_in_our_bibles");
  });

  it("refuses a tidy form longer than the contract allows", () => {
    const odd = (count: number) => `Luke 1:${Array.from({ length: count }, (_, i) => 2 * i + 1).join(", ")}`;
    expect(read(odd(30)).reference.length).toBeLessThanOrEqual(120);
    expect(reason(odd(50))).toBe("too_long");
  });

  it("accepts a long way of writing a short tidy form", () => {
    const written = Array.from({ length: 100 }, (_, i) => `Proverbs 3:${i + 1}`).join("; ");
    expect(read(written).reference).toBe("Proverbs 3:1-100");
  });

  it("holds the longest reference equal to the contract's", () => {
    expect(MAX_REFERENCE).toBe(MAX_CHARACTERS.reference);
  });

  it.each(["a", "1 ", "Luke 15:3, ", " ", "Luke 1; ", "1", "(", "New "])("answers 200,000 characters of %j fast", (unit) => {
    const text = unit.repeat(Math.ceil(200_000 / unit.length));
    for (const ask of [parseReference, findOtherVersion]) {
      const start = performance.now();
      ask(text);
      expect(performance.now() - start).toBeLessThan(1000);
    }
  });
});

describe("findBook", () => {
  it("finds every book by its name and every short form", () => {
    for (const book of BOOKS) {
      expect(findBook(book.name)).toEqual({ kind: "ours", book });
      expect(BOOK_FORMS.some(([, id]) => id === book.id)).toBe(true);
    }
    for (const [form, id] of BOOK_FORMS) {
      expect(findBook(form), form).toMatchObject({ kind: "ours", book: { id } });
      expect(findBook(`${form.toUpperCase()}.`), form).toMatchObject({ kind: "ours", book: { id } });
    }
  });

  it("has no form that belongs to two books", () => {
    const forms = BOOK_FORMS.map(([form]) => form);
    expect(forms.length).toBe(new Set(forms).size);
  });

  it.each(["Jud", "Ju", "Jo", "Ma", "Ph", "Ez", "Ha", "Ze", "Corinthians", "Sam", "Kings", "Peter", "Timothy"])(
    "does not guess %s",
    (form) => {
      expect(findBook(form)).toEqual({ kind: "unclear" });
    },
  );

  it("takes Phil as Philippians and John with no number as the Gospel", () => {
    expect(findBook("Phil")).toMatchObject({ book: { id: "PHP" } });
    expect(findBook("John")).toMatchObject({ book: { id: "JHN" } });
    expect(findBook("Isaiah")).toMatchObject({ book: { id: "ISA" } });
  });
});

describe("verseName", () => {
  it("names one verse in the tidy form", () => {
    expect(verseName("ACT", 8, 37)).toBe("Acts 8:37");
    expect(verseName("JUD", 1, 3)).toBe("Jude 3");
    expect(verseName("PSA", 23, 1)).toBe("Psalm 23:1");
  });
});
