import { AGE_BANDS, approvedBook, bookSchema, bookViewSchema, countWords, fileRefSchema, pageSchemaFor, toBookView } from ".";
import type { Book, Page } from ".";
import { testBook, testDraftBook, testPage } from "./test-book";

const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");

/** The paths the schema refuses, each once; empty when the book is fine. */
const refused = (book: unknown, schema: typeof bookSchema | typeof approvedBook = bookSchema) => [
  ...new Set((schema.safeParse(book).error?.issues ?? []).map((issue) => issue.path.join("."))),
];

const withPage = (over: Partial<Page>, book: Partial<Book> = {}) =>
  testBook({ pages: testBook().pages.map((page, index) => (index === 2 ? { ...page, ...over } : page)), ...book });

const characterStory = (over: Partial<Book> = {}): Partial<Book> => ({
  kind: "character",
  scriptureRef: null,
  value: "honesty",
  closingVerseRef: "Ephesians 4:25",
  faithfulness: null,
  ...over,
});

describe("a book of each kind", () => {
  it("a Bible story has a reference and no value; a closing verse is up to it", () => {
    expect(refused(testBook())).toEqual([]);
    expect(refused(testBook({ closingVerseRef: "Psalm 23:1" }))).toEqual([]);
    expect(refused(testBook({ scriptureRef: null }))).toEqual(["scriptureRef"]);
    expect(refused(testBook({ value: "honesty" }))).toEqual(["value"]);
  });

  it("a character-building story has a value and a closing verse, and is never tied to a passage", () => {
    expect(refused(testBook(characterStory()))).toEqual([]);
    expect(refused(testBook(characterStory({ value: null })))).toEqual(["value"]);
    expect(refused(testBook(characterStory({ closingVerseRef: null })))).toEqual(["closingVerseRef"]);
    expect(refused(testBook(characterStory({ scriptureRef: "Luke 15:3-7" })))).toEqual(["scriptureRef"]);
    expect(refused(testBook(characterStory({ faithfulness: [] })))).toEqual(["faithfulness"]);
  });

  it("before the story is written there is no title, closing verse, question, character, or page yet", () => {
    expect(refused(testDraftBook())).toEqual([]);
    expect(refused(testDraftBook(characterStory({ closingVerseRef: null })))).toEqual([]);
  });
});

describe("the pages", () => {
  it("a page's words fit the book's age band, up to and including the most", () => {
    expect(refused(withPage({ text: words(25) }))).toEqual([]);
    expect(refused(withPage({ text: words(26) }))).toEqual(["pages.2.text"]);
    expect(refused(withPage({ text: words(50) }, { ageBand: "6-8" }))).toEqual([]);
    expect(refused(withPage({ text: words(51) }, { ageBand: "6-8" }))).toEqual(["pages.2.text"]);
    expect(refused(withPage({ text: words(90) }, { ageBand: "9-12" }))).toEqual([]);
    expect(refused(withPage({ text: words(91) }, { ageBand: "9-12" }))).toEqual(["pages.2.text"]);
  });

  it("one page can be checked against a band by itself", () => {
    expect(pageSchemaFor("3-5").safeParse(testPage(1, { text: words(26) })).success).toBe(false);
    expect(pageSchemaFor("6-8").safeParse(testPage(1, { text: words(26) })).success).toBe(true);
  });

  it("a page with no words is refused", () => {
    expect(refused(withPage({ text: "  " }))).toEqual(["pages.2.text"]);
  });

  it("are numbered from 1 in order", () => {
    expect(refused(testBook({ pages: [...testBook().pages].reverse() }))).toContain("pages");
    expect(refused(withPage({ pageNumber: 2 }))).toEqual(["pages"]);
  });

  it("are all there or not there at all", () => {
    const five = testBook().pages.slice(0, 5);
    for (const state of ["making", "failed", "in_review", "approved"] as const) {
      expect(refused(testBook({ state, pages: five })), state).toEqual(["pages"]);
    }
  });

  it("a tap label is at most four words, and a spot stays inside the picture", () => {
    const tap = (over: Partial<Page["tapTarget"]>) =>
      refused(withPage({ tapTarget: { label: "the lost little sheep", object: "a sheep", spot: null, ...over } }));
    expect(tap({})).toEqual([]);
    expect(tap({ label: "the lost little white sheep" })).toEqual(["pages.2.tapTarget.label"]);
    expect(tap({ spot: { x: 0, y: 1, radius: 0.1 } })).toEqual([]);
    expect(tap({ spot: { x: 1.2, y: 0.5, radius: 0.1 } })).toEqual(["pages.2.tapTarget.spot.x"]);
    expect(tap({ spot: { x: 0.5, y: 0.5, radius: 0 } })).toEqual(["pages.2.tapTarget.spot.radius"]);
  });
});

describe("a book ready to check", () => {
  const inReview = (over: Partial<Book>) => refused(testBook({ state: "in_review", ...over }));

  it("has a title, one to four characters, one to five questions, and every page", () => {
    const [character] = testBook().characters;
    const cast = (count: number) => Array.from({ length: count }, (_, i) => ({ ...character!, position: i + 1 }));
    expect(inReview({})).toEqual([]);
    expect(inReview({ title: "" })).toEqual(["title"]);
    expect(inReview({ characters: cast(4) })).toEqual([]);
    expect(inReview({ characters: [] })).toEqual(["characters"]);
    expect(inReview({ characters: cast(5) })).toEqual(["characters"]);
    expect(inReview({ questions: [] })).toEqual(["questions"]);
    expect(inReview({ questions: Array(6).fill("Why?") })).toEqual(["questions"]);
    expect(inReview({ pages: [] })).toEqual(["pages"]);
  });

  it("may still have a picture that failed or was refused", () => {
    const page = testPage(3, { picture: null, pictureState: "blocked", approved: false });
    expect(inReview({ pages: testBook().pages.map((each) => (each.pageNumber === 3 ? page : each)) })).toEqual([]);
  });
});

describe("approval", () => {
  it("a part whose picture is not ready cannot be approved", () => {
    expect(refused(withPage({ pictureState: "making" }, { state: "in_review" }))).toEqual(["pages.2.approved"]);
    const cover = { ...testBook().cover, artState: "making" as const };
    expect(refused(testBook({ state: "in_review", cover }))).toEqual(["cover.approved"]);
  });

  it("a ready picture has a file", () => {
    expect(refused(withPage({ picture: null, approved: false }, { state: "in_review" }))).toEqual(["pages.2.picture"]);
  });

  it("an approved book has every page and the cover approved", () => {
    expect(refused(withPage({ approved: false }))).toEqual(["pages.2.approved"]);
    expect(refused(testBook({ cover: { ...testBook().cover, approved: false } }))).toEqual(["cover.approved"]);
  });

  it("approvedBook takes an approved book and nothing less", () => {
    expect(refused(testBook(), approvedBook)).toEqual([]);
    expect(approvedBook.safeParse(testBook({ state: "in_review" })).success).toBe(false);
    expect(approvedBook.safeParse(withPage({ approved: false })).success).toBe(false);
    expect(approvedBook.safeParse(withPage({ text: words(26) })).success).toBe(false);
    expect(approvedBook.safeParse(testBook({ scriptureRef: null })).success).toBe(false);
    expect(approvedBook.safeParse(testDraftBook()).success).toBe(false);
  });
});

describe("faithfulness", () => {
  it("each note names a page of the book", () => {
    expect(refused(testBook({ faithfulness: [{ pageNumber: 6, note: "Added." }] }))).toEqual([]);
    expect(refused(testBook({ faithfulness: [{ pageNumber: 7, note: "Added." }] }))).toEqual([
      "faithfulness.0.pageNumber",
    ]);
  });
});

describe("a narration", () => {
  it("has its words in order, each ending after it starts", () => {
    const withWords = (list: { text: string; startMs: number; endMs: number }[]) =>
      refused(withPage({ narrations: [{ ...testPage(1).narrations[0]!, words: list }] }));
    expect(withWords([{ text: "a", startMs: 0, endMs: 5 }, { text: "b", startMs: 5, endMs: 9 }])).toEqual([]);
    expect(withWords([{ text: "a", startMs: 5, endMs: 4 }])).toEqual(["pages.2.narrations.0.words"]);
    expect(withWords([{ text: "a", startMs: 5, endMs: 9 }, { text: "b", startMs: 0, endMs: 4 }])).toEqual([
      "pages.2.narrations.0.words",
    ]);
  });
});

describe("a file reference", () => {
  it("is a key, never an address", () => {
    const file = { key: "books/1/page.png", mimeType: "image/png", width: 4, height: 3 };
    expect(fileRefSchema.safeParse(file).success).toBe(true);
    for (const key of ["https://files.example/page.png", "mock:sample/cover.png", "/books/1", "books/../x", ""]) {
      expect(fileRefSchema.safeParse({ ...file, key }).success, key).toBe(false);
    }
  });

  it("has a width with its height, or neither for sound", () => {
    const file = { key: "books/1/a.mp3", mimeType: "audio/mpeg" };
    expect(fileRefSchema.safeParse({ ...file, width: null, height: null }).success).toBe(true);
    expect(fileRefSchema.safeParse({ ...file, width: 4, height: null }).success).toBe(false);
  });
});

describe("toBookView", () => {
  it("puts an address on every file and changes nothing else", async () => {
    const book = testBook({ cover: { ...testBook().cover, titled: testBook().cover.art } });
    const asked: string[] = [];
    const view = await toBookView(book, async (key) => {
      asked.push(key);
      return `https://files.example/${key}?signed`;
    });

    expect(bookViewSchema.safeParse(view).error).toBeUndefined();
    expect(asked).toHaveLength(6 * 2 + 1 + 2);
    const without = JSON.parse(JSON.stringify(view, (name, value) => (name === "url" ? undefined : value)));
    expect(without).toEqual(JSON.parse(JSON.stringify(book)));
    expect(view.pages[0]!.picture!.url).toBe("https://files.example/books/1/page-1.png?signed");
    expect(view.pages[0]!.narrations[0]!.audio.url).toBe("https://files.example/books/1/page-1.mp3?signed");
    expect(view.characters[0]!.reference!.url).toContain("shepherd");
    expect(view.cover.art!.url).toContain("cover");
    expect(view.cover.titled!.url).toContain("cover");
  });

  it("a part with no file stays with none", async () => {
    const view = await toBookView(testDraftBook(), (key) => key);
    expect(view.cover.art).toBeNull();
  });
});

describe("the age bands", () => {
  it("are the design's", () => {
    expect(AGE_BANDS["3-5"]).toMatchObject({ maxWordsPerPage: 25, targetWords: { min: 10, max: 20 }, suggestedPageCount: 6 });
    expect(AGE_BANDS["6-8"]).toMatchObject({ maxWordsPerPage: 50, targetWords: { min: 20, max: 40 }, suggestedPageCount: 10 });
    expect(AGE_BANDS["9-12"]).toMatchObject({ maxWordsPerPage: 90, targetWords: { min: 40, max: 70 }, suggestedPageCount: 14 });
  });

  it("a word is what stands between white space", () => {
    expect(countWords("  One little\n\tsheep, ninety-nine more. ")).toBe(5);
    expect(countWords(" ")).toBe(0);
  });
});
