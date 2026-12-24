import { providerCalls } from "@swistory/shared/db/schema";
import { addAuthUser, createTestDb, type TestDb } from "@swistory/shared/db/testing";
import { createMemoryStore, type FileStore } from "@swistory/shared/storage";
import { bookSchema, type Book, type FileRef } from "../contract";
import { approveAll, ensureAccount, getApprovedBook, getBook } from "../store";
import { makeSampleBook, readSampleFile, sampleBook } from ".";

let test: TestDb;
let files: FileStore;
let made: Book;
let ownerId: string;

beforeAll(async () => {
  test = await createTestDb();
  files = createMemoryStore();
  ownerId = await addAuthUser(test.client);
  await ensureAccount(test.db, { id: ownerId, email: "parent@example.com" });
  made = await makeSampleBook(test.db, files, ownerId);
});

afterAll(async () => {
  await test.close();
});

// Roadmap item 2's "done when": the sample book made through the mock adapters, saved, and read
// back in the book's shape.
describe("the round trip", () => {
  it("reads back as a Book that parses, and it is what makeSampleBook returned", async () => {
    const book = await getBook(test.db, made.id, { ownerId });
    expect(bookSchema.safeParse(book).error).toBeUndefined();
    expect(book).toEqual(made);
  });

  it("holds the draft's words, characters, and tap targets, and what was chosen", () => {
    const same = ["kind", "title", "scriptureRef", "value", "closingVerseRef", "translation", "questions", "ageBand", "pageCount", "styleId", "idea", "storyPlan"] as const;
    for (const field of same) expect(made[field], field).toEqual(sampleBook[field]);
    expect(made.cover.illustrationPrompt).toBe(sampleBook.cover.illustrationPrompt);
    expect(made.characters.map(({ name, description, position }) => ({ name, description, position }))).toEqual(
      sampleBook.characters.map(({ name, description, position }) => ({ name, description, position })),
    );
    expect(made.pages.map(({ pageNumber, text, illustrationPrompt }) => ({ pageNumber, text, illustrationPrompt }))).toEqual(
      sampleBook.pages.map(({ pageNumber, text, illustrationPrompt }) => ({ pageNumber, text, illustrationPrompt })),
    );
    // A made book never has a spot: no provider finds one.
    expect(made.pages.map((page) => page.tapTarget)).toEqual(
      sampleBook.pages.map((page) => ({ ...page.tapTarget, spot: null })),
    );
  });

  it("holds the sample's files byte for byte, under its own keys", async () => {
    const pairs: [FileRef, FileRef][] = [
      [made.cover.art!, sampleBook.cover.art],
      ...made.characters.map((each, i): [FileRef, FileRef] => [each.reference!, sampleBook.characters[i]!.reference!]),
      ...made.pages.flatMap((page, i): [FileRef, FileRef][] => [
        [page.picture!, sampleBook.pages[i]!.picture],
        [page.narrations[0]!.audio, sampleBook.pages[i]!.narrations[0]!.audio],
      ]),
    ];
    expect(pairs).toHaveLength(15);
    for (const [mine, sample] of pairs) {
      expect(mine.key).toMatch(new RegExp(`^books/${made.id}/`));
      expect({ ...mine, key: "" }).toEqual({ ...sample, key: "" });
      expect(await files.get(mine.key)).toEqual(await readSampleFile(sample.key));
    }
    expect(new Set(pairs.map(([mine]) => mine.key)).size).toBe(15);
  });

  it("holds the sample's narration, fresh", () => {
    const narrations = (book: Book) =>
      book.pages.map((page) => page.narrations.map((narration) => ({ ...narration, audio: null })));
    expect(narrations(made)).toEqual(narrations(sampleBook));
  });

  it("logged every provider call on the book, each done and free", async () => {
    const calls = await test.db.select().from(providerCalls);
    // A story, a check, two characters, six pages, a cover, a check of each of the nine, six voices.
    expect(calls).toHaveLength(1 + 1 + 2 + 6 + 1 + 9 + 6);
    expect(calls.every((call) => call.status === "done" && call.costUsd === 0 && call.bookId === made.id)).toBe(true);
  });

  it("waits for a grown-up: no adult has approved it", async () => {
    expect(made.state).toBe("in_review");
    expect(await getApprovedBook(test.db, made.id)).toBeNull();
    await approveAll(test.db, made.id, made);
    expect(await getApprovedBook(test.db, made.id)).toMatchObject({ id: made.id, state: "approved" });
  });
});
