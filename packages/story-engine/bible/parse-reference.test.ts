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
  ["Luke 15:3\u20107", "Luke 15:3-7"],
  ["Luke 15:3\u201111", "Luke 15:3-11"],
  ["Song of Sol 2:1", "Song of Solomon 2:1"],
  ["Song of Sol. 2:1", "Song of Solomon 2:1"],
  ["Canticle of Canticles 1", "Song of Solomon 1"],
  ["1 Jo 3:16", "1 John 3:16"],
  ["Jam 1:2", "James 1:2"],
  ["Phl 4:13", "Philippians 4:13"],
  ["1 S 17", "1 Samuel 17"],
  ["1 K 3", "1 Kings 3"],
  ["Acts of the Apostles 2", "Acts 2"],
  ["Revelations 3", "Revelation 3"],
  ["Revelation of John 3", "Revelation 3"],
  ["The Psalms 23", "Psalm 23"],
  ["Book of Ruth 1", "Ruth 1"],
  ["The Book of Psalms 23", "Psalm 23"],
  ["The Gospel of Luke 2", "Luke 2"],
  ["Gospel according to John 3:16", "John 3:16"],
  ["The Song of Songs 2:1", "Song of Solomon 2:1"],
  ["Ezra 3", "Ezra 3"],
  ["John 3:16.", "John 3:16"],
  ["John 3:16 (NIV).", "John 3:16"],
  ["Proverb 3:5", "Proverbs 3:5"],
  ["Philm 6", "Philemon 6"],
  ["Ruth; Jb", "Ruth; Job"],
  ["Ruth; Jb 3", "Ruth; Job 3"],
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
    ["John 3:16 New King James Bible", "NKJV"],
    ["John 3:16, NIV", "NIV"],
    ["John 3:16 [NIV]", "NIV"],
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
    "Luke 15:3\u20147",
    "John 3:16 Newer King James Version",
    "John 3:16 Revised King James Version",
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

  // A real book inside longer words is never called made up, and no new form is accepted.
  it.each([
    "Tobit chapter 4",
    "Tobit ch. 4:15",
    "Sirach chapter 3 verse 1",
    "First Book of Maccabees 2",
    "Book of 1 Maccabees 2",
    "Additions to the Book of Esther 11",
    "Luke chapter 15",
    "First Book of Samuel 3",
    "First Letter of John 4:8",
    "Letter to the Romans 8:28",
    "St. Luke 15:4",
    "See John 3:16",
    "NIV John 3:16",
    "David and Goliath 1 Samuel 17",
    "Dragons 3 verse 1",
    "Mc 2",
  ])("says only that it cannot read %j", (written) => {
    expect(reason(written)).toBe("unreadable");
  });

  it.each([
    "Lk chapter 15",
    "See Lk 15",
    "1 Jn chapter 4",
    "1 Mc chapter 2",
    "Ben Sira chapter 3",
    "Prayer of Manasseh verse 1",
    "John's Gospel 3",
    "John’s 3",
    "Tobit's story 4",
    "Red Dragons 3:1",
  ])("calls %j unreadable: only a name of one word can be no book", (written) => {
    expect(reason(written)).toBe("unreadable");
  });

  it.each(["Dragons 3:1", "3 Samuel 1", "1 Macabees 1", "Dragons 3:1-4, 6", "Dragons 3–4"])(
    "still names no book for %j",
    (written) => {
      expect(reason(written)).toBe("no_such_book");
    },
  );

  it("knows Mc with a number is Maccabees", () => {
    expect(reason("1 Mc 2")).toBe("not_in_our_bibles");
  });

  it("answers a name of very many words fast", () => {
    const start = performance.now();
    expect(reason(`${"a ".repeat(100_000)}3:1`)).toBe("unreadable");
    expect(performance.now() - start).toBeLessThan(1000);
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
    "Jth",
    "Wisd of Sol",
    "The Wisdom of Solomon",
    "Wisdom of Ben Sira",
    "Book of Tobit",
    "Book of Enoch",
    "Bel and Dragon",
    "Song of the Three Jews",
    "Song of Thr",
    "Pr of Azariah",
    "Letter of Jer",
    "Greek Esther",
    "AddEsth",
    "Greek Additions to Esther",
  ])("knows %s is not in our Bibles", (name) => {
    expect(reason(name)).toBe("not_in_our_bibles");
    expect(reason(`${name} 1:1`)).toBe("not_in_our_bibles");
  });

  it.each(["1 Ma 2:1", "1 Mcc 2", "4 Ezra 3", "3 Ezra 1", "IV Ezra 3"])("knows %s is not in our Bibles", (written) => {
    expect(reason(written)).toBe("not_in_our_bibles");
  });

  it("leaves 1 Ezra and a misspelling as books that do not exist", () => {
    expect(reason("1 Ezra 1")).toBe("no_such_book");
    expect(reason("1 Macabees 1")).toBe("no_such_book");
  });

  it.each(["New", "Newer", "Revised"])("never reads '%s King James Version' as the KJV", (word) => {
    const parsed = parseReference(`John 3:16 ${word} King James Version`);
    if (word === "New") expect(parsed).toMatchObject({ readable: true, otherVersion: "NKJV" });
    else expect(parsed).toEqual({ readable: false, reason: "unreadable", otherVersion: null });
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

  it.each(["a", "1 ", "Luke 15:3, ", " ", "Luke 1; ", "1", "(", "New ", "the ", "book of ", "[", ", NIV", " New KJV"])("answers 200,000 characters of %j fast", (unit) => {
    const text = unit.repeat(Math.ceil(200_000 / unit.length));
    for (const ask of [parseReference, findOtherVersion]) {
      const start = performance.now();
      ask(text);
      expect(performance.now() - start).toBeLessThan(1000);
    }
  });
});

// The SBL abbreviations and the common three letter ones, written out so that a lost or wrong form shows.
const USUAL: [id: string, ...forms: string[]][] = [
  ["GEN", "Gen"],
  ["EXO", "Exod", "Exo"],
  ["LEV", "Lev"],
  ["NUM", "Num"],
  ["DEU", "Deut", "Deu"],
  ["JOS", "Josh", "Jos"],
  ["JDG", "Judg", "Jdg"],
  ["RUT", "Ruth", "Rut"],
  ["1SA", "1 Sam", "1 Sa"],
  ["2SA", "2 Sam", "2 Sa"],
  ["1KI", "1 Kgs", "1 Ki"],
  ["2KI", "2 Kgs", "2 Ki"],
  ["1CH", "1 Chr", "1 Ch"],
  ["2CH", "2 Chr", "2 Ch"],
  ["EZR", "Ezra", "Ezr"],
  ["NEH", "Neh"],
  ["EST", "Esth", "Est"],
  ["JOB", "Job"],
  ["PSA", "Ps", "Psa", "Pss"],
  ["PRO", "Prov", "Pro"],
  ["ECC", "Eccl", "Ecc"],
  ["SNG", "Song", "Sng", "SoS"],
  ["ISA", "Isa"],
  ["JER", "Jer"],
  ["LAM", "Lam"],
  ["EZK", "Ezek", "Ezk"],
  ["DAN", "Dan"],
  ["HOS", "Hos"],
  ["JOL", "Joel", "Jol"],
  ["AMO", "Amos", "Amo"],
  ["OBA", "Obad", "Oba"],
  ["JON", "Jonah", "Jon"],
  ["MIC", "Mic"],
  ["NAM", "Nah", "Nam"],
  ["HAB", "Hab"],
  ["ZEP", "Zeph", "Zep"],
  ["HAG", "Hag"],
  ["ZEC", "Zech", "Zec"],
  ["MAL", "Mal"],
  ["MAT", "Matt", "Mat", "Mt"],
  ["MRK", "Mark", "Mrk", "Mk"],
  ["LUK", "Luke", "Luk", "Lk"],
  ["JHN", "John", "Jhn", "Jn"],
  ["ACT", "Acts", "Act"],
  ["ROM", "Rom"],
  ["1CO", "1 Cor", "1 Co"],
  ["2CO", "2 Cor", "2 Co"],
  ["GAL", "Gal"],
  ["EPH", "Eph"],
  ["PHP", "Phil", "Php"],
  ["COL", "Col"],
  ["1TH", "1 Thess", "1 Th"],
  ["2TH", "2 Thess", "2 Th"],
  ["1TI", "1 Tim", "1 Ti"],
  ["2TI", "2 Tim", "2 Ti"],
  ["TIT", "Titus", "Tit"],
  ["PHM", "Phlm", "Phm"],
  ["HEB", "Heb"],
  ["JAS", "Jas"],
  ["1PE", "1 Pet", "1 Pe"],
  ["2PE", "2 Pet", "2 Pe"],
  ["1JN", "1 John", "1 Jn"],
  ["2JN", "2 John", "2 Jn"],
  ["3JN", "3 John", "3 Jn"],
  ["JUD", "Jude"],
  ["REV", "Rev"],
];

describe("findBook", () => {
  it("lists the usual forms of all 66 books", () => {
    expect(USUAL.map(([id]) => id)).toEqual(BOOKS.map((book) => book.id));
  });

  it.each(USUAL)("finds %s by its usual short forms", (id, ...forms) => {
    for (const form of forms) {
      expect(findBook(form), form).toMatchObject({ kind: "ours", book: { id } });
      expect(findBook(form.replace(" ", "")), form).toMatchObject({ kind: "ours", book: { id } });
    }
  });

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
