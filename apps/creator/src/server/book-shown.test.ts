import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { books } from "@swistory/shared/db/schema";
import { getFileStore } from "@swistory/shared/storage";
import { lookUpClosingVerse } from "@swistory/story-engine/bible";
import { createBook } from "@swistory/story-engine/store";
import { sampleBook } from "@swistory/story-engine/sample";
import { TRANSLATION_LABELS } from "@/lib/labels";
import { addJob, newAccount, setState, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { ADDRESS_SECONDS } from "./book-files";
import { closingVerseOf, openBook, openMadeBook, readShown } from "./book-shown";

vi.mock("@swistory/shared/db", () => import("@/testing/db"));

openTestDb();

let accountId: string;
beforeAll(async () => {
  await seedPlaceholderPrices(testDb().db);
});
beforeEach(async () => {
  accountId = await newAccount();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("closingVerseOf", () => {
  it("has the lookup's words, its tidy reference, and the Bible's name", async () => {
    const found = await lookUpClosingVerse("psalm 23:1", "kjv");
    if (!found.found) throw new Error("The verse was not found");

    expect(await closingVerseOf({ closingVerseRef: "psalm 23:1", translation: "kjv" })).toEqual({
      reference: found.reference,
      words: found.text,
      bible: TRANSLATION_LABELS.kjv,
    });
  });

  it("keeps a reference that is not found as typed, with no words", async () => {
    expect(await closingVerseOf({ closingVerseRef: "psalm 999:1", translation: "web" })).toEqual({
      reference: "psalm 999:1",
      words: null,
      bible: TRANSLATION_LABELS.web,
    });
  });

  it("is null for a book with no closing verse", async () => {
    expect(await closingVerseOf({ closingVerseRef: null, translation: "web" })).toBeNull();
  });
});

describe("readShown", () => {
  it("reads the owner's book, its job, its open parts, the costs, and the closing verse", async () => {
    const book = await wholeBook(accountId);
    await testDb().db.update(books).set({ closingVerseRef: "Psalm 23:1" }).where(eq(books.id, book.id));
    await addJob(book, {
      kind: "page_picture",
      state: "running",
      pageId: book.pages[1]!.id,
      progress: { parts: [{ kind: "page", number: 2, state: "making", code: null }] },
    });
    await addJob(book, { kind: "book", state: "done" });
    // The store under every `bookFiles()`.
    const urlFor = vi.spyOn(getFileStore(), "urlFor");

    const shown = (await readShown(accountId, book.id))!;

    expect(shown.book).toMatchObject({ id: book.id, title: book.title, state: "in_review" });
    expect(shown.book.pages[0]!.picture).toMatchObject({ key: book.pages[0]!.picture!.key, url: expect.any(String) });
    expect(urlFor).toHaveBeenCalledWith(book.pages[0]!.picture!.key, { expiresInSeconds: ADDRESS_SECONDS });
    expect(shown.making).toMatchObject({ kind: "book", status: "done" });
    expect(shown.parts.pages.map(({ open }) => open)).toEqual([null, "page_picture", null, null, null, null]);
    expect(shown.costs["cost:new_picture"]).toEqual({ credits: 1, kind: "picture" });
    const verse = await lookUpClosingVerse("Psalm 23:1", book.translation);
    expect(shown.closingVerse!.words).toBe(verse.found && verse.text);
  });

  it("has no making for a book that has had no job", async () => {
    const { id } = await wholeBook(accountId);

    expect((await readShown(accountId, id))!.making).toBeNull();
  });

  it("does not find another account's book, or an id that names nothing", async () => {
    const { id } = await wholeBook(accountId);

    expect(await readShown(await newAccount(), id)).toBeNull();
    expect(await readShown(accountId, "nothing")).toBeNull();
    expect(await readShown(accountId, randomUUID())).toBeNull();
  });
});

describe("openBook and openMadeBook", () => {
  const draft = () => createBook(testDb().db, accountId, sampleBook);

  it("send a draft to Create", async () => {
    const { id } = await draft();

    expect(await openBook(accountId, id)).toEqual({ goTo: `/create?book=${id}` });
    expect(await openMadeBook(accountId, id)).toEqual({ goTo: `/create?book=${id}` });
  });

  it("send a book that is not found to My books", async () => {
    const id = randomUUID();

    expect(await openBook(accountId, id)).toEqual({ goTo: "/books" });
    expect(await openMadeBook(accountId, id)).toEqual({ goTo: "/books" });
  });

  it.each(["making", "failed"] as const)("open a %s book, but not as a made one", async (state) => {
    const { id } = await wholeBook(accountId);
    await setState(id, state);

    expect(await openBook(accountId, id)).toMatchObject({ shown: { book: { id, state } } });
    expect(await openMadeBook(accountId, id)).toEqual({ goTo: `/books/${id}` });
  });

  it.each(["in_review", "approved"] as const)("open a book that is %s", async (state) => {
    const { id } = await wholeBook(accountId, state);

    expect(await openBook(accountId, id)).toMatchObject({ shown: { book: { id, state } } });
    expect(await openMadeBook(accountId, id)).toMatchObject({ shown: { book: { id, state } } });
  });
});
