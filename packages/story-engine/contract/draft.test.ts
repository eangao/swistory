import { bookChoicesSchema, storyDraftSchema, storyDraftSchemaFor, type BookChoices, type StoryDraft } from ".";

const draft = (over: Partial<StoryDraft> = {}): StoryDraft => ({
  title: "The Lost Sheep",
  kind: "bible",
  scriptureRef: "Luke 15:3-7",
  value: null,
  characters: [{ name: "The shepherd", description: "A kind man." }],
  cover: { illustrationPrompt: "A shepherd on a hill." },
  pages: Array.from({ length: 6 }, (_, i) => ({
    text: `Words of page ${i + 1}.`,
    illustrationPrompt: "A hill.",
    tapTarget: { label: "the hill", object: "a hill" },
  })),
  closingVerseRef: null,
  questions: ["Who looks after you?"],
  ...over,
});

const choices = (over: Partial<BookChoices> = {}): BookChoices => ({
  kind: "bible",
  idea: "the lost sheep",
  storyPlan: "A plan.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  ageBand: "3-5",
  pageCount: 6,
  styleId: "soft-watercolor",
  translation: "web",
  ...over,
});

const refused = (schema: { safeParse(value: unknown): { error?: { issues: { path: PropertyKey[] }[] } } }, value: unknown) =>
  (schema.safeParse(value).error?.issues ?? []).map((issue) => issue.path.join("."));

describe("a story draft", () => {
  it("holds what a model can know, and drops anything else", () => {
    const parsed = storyDraftSchema.parse({ ...draft(), closingVerse: { text: "In the beginning" }, id: "x" });
    expect(parsed).toEqual(draft());
  });

  it("follows the rules of its kind", () => {
    expect(refused(storyDraftSchema, draft({ scriptureRef: null }))).toEqual(["scriptureRef"]);
    expect(refused(storyDraftSchema, draft({ kind: "character", scriptureRef: null, value: "honesty" }))).toEqual([
      "closingVerseRef",
    ]);
    expect(
      refused(
        storyDraftSchema,
        draft({ kind: "character", scriptureRef: null, value: "honesty", closingVerseRef: "Ephesians 4:25" }),
      ),
    ).toEqual([]);
  });

  it("has a title, one to four characters, and one to five questions", () => {
    expect(refused(storyDraftSchema, draft({ title: " " }))).toEqual(["title"]);
    expect(refused(storyDraftSchema, draft({ characters: [] }))).toEqual(["characters"]);
    expect(refused(storyDraftSchema, draft({ questions: [] }))).toEqual(["questions"]);
  });

  it("fits the book it was written for", () => {
    const schema = storyDraftSchemaFor({ kind: "bible", ageBand: "3-5", pageCount: 6 });
    const long = Array(26).fill("word").join(" ");
    const pages = draft().pages;
    expect(refused(schema, draft())).toEqual([]);
    expect(refused(schema, draft({ pages: pages.slice(0, 5) }))).toEqual(["pages"]);
    expect(refused(schema, draft({ pages: [{ ...pages[0]!, text: long }, ...pages.slice(1)] }))).toEqual(["pages.0.text"]);
    expect(refused(storyDraftSchemaFor({ kind: "character", ageBand: "3-5", pageCount: 6 }), draft())).toEqual(["kind"]);
  });
});

describe("what a grown-up chose", () => {
  it("has a reference for a Bible story and a value for a character-building one", () => {
    expect(refused(bookChoicesSchema, choices())).toEqual([]);
    expect(refused(bookChoicesSchema, choices({ kind: "character", scriptureRef: null, value: "honesty" }))).toEqual([]);
    expect(refused(bookChoicesSchema, choices({ scriptureRef: null }))).toEqual(["scriptureRef"]);
    expect(refused(bookChoicesSchema, choices({ kind: "character" }))).toEqual(["scriptureRef", "value"]);
  });

  it("refuses an empty idea and a length that is not offered", () => {
    expect(refused(bookChoicesSchema, choices({ idea: "  " }))).toEqual(["idea"]);
    expect(refused(bookChoicesSchema, { ...choices(), pageCount: 8 })).toEqual(["pageCount"]);
  });
});
