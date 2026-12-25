import { randomUUID } from "node:crypto";
import type { Book, FaithfulnessNote } from "../contract";
import { draftBook, honestyChoices, openWorld, wholeBook } from "../stages/testing";
import {
  bookFileKey,
  getBook,
  lockBook,
  restPictures,
  saveCharacterLook,
  saveRewrite,
  saveStory,
  setCharacterReferenceState,
  setCoverArtState,
  setFaithfulness,
  setPictureState,
} from ".";
import { sampleDraft } from "../sample/book";

const world = openWorld();
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const note = (pageNumber: number, words: string): FaithfulnessNote => ({ pageNumber, note: words });

describe("lockBook", () => {
  it("gives the book to its owner, or to a caller that names none", async () => {
    const book = await draftBook(world);
    expect(await world.db.transaction((tx) => lockBook(tx, book.id))).toEqual(book);
    expect(await world.db.transaction((tx) => lockBook(tx, book.id, { ownerId: world.accountId }))).toEqual(book);
  });

  it("is null for another owner, a book that is gone, and an id that is not one", async () => {
    const book = await draftBook(world);
    expect(await world.db.transaction((tx) => lockBook(tx, book.id, { ownerId: randomUUID() }))).toBeNull();
    expect(await world.db.transaction((tx) => lockBook(tx, randomUUID()))).toBeNull();
    expect(await world.db.transaction((tx) => lockBook(tx, "not-an-id"))).toBeNull();
  });
});

describe("saveCharacterLook", () => {
  const reference = (book: Book) => ({
    key: bookFileKey(book.id, "character-1", "image/png"),
    mimeType: "image/png",
    width: 4,
    height: 3,
  });

  it("saves the look with its picture and gives back the old file", async () => {
    const book = await wholeBook(world);
    const [character] = book.characters;
    const look = { name: "Tamar", description: "A tall woman in a red cloak.", reference: reference(book) };
    expect(await saveCharacterLook(world.db, character!.id, look)).toEqual([character!.reference]);
    expect((await read(book)).characters[0]).toMatchObject({ ...look, referenceState: "ready" });
  });

  it("saves neither when one does not fit", async () => {
    const book = await wholeBook(world);
    const look = { name: "Tamar", description: "A tall woman.", reference: { ...reference(book), key: "" } };
    await expect(saveCharacterLook(world.db, book.characters[0]!.id, look)).rejects.toThrow();
    expect((await read(book)).characters).toEqual(book.characters);
  });
});

describe("saveRewrite", () => {
  it("replaces this page's notes and keeps the others, in page order", async () => {
    const book = await wholeBook(world, { state: "approved" });
    await setFaithfulness(world.db, book.id, [note(1, "one"), note(2, "old"), note(4, "four")]);
    await saveRewrite(world.db, book.pages[1]!.id, {
      text: "The sheep slept.",
      notes: [note(1, "not this page"), note(2, "new a"), note(2, "new b")],
    });
    const now = await read(book);
    expect(now.pages[1]).toMatchObject({ text: "The sheep slept.", approved: false });
    expect(now.state).toBe("in_review");
    expect(now.faithfulness).toEqual([note(1, "one"), note(2, "new a"), note(2, "new b"), note(4, "four")]);
  });

  it("keeps both of two rewrites whose checks each saw the other page's old words", async () => {
    const book = await wholeBook(world);
    await setFaithfulness(world.db, book.id, [note(2, "old two"), note(3, "old three")]);
    await saveRewrite(world.db, book.pages[2]!.id, { text: "Three.", notes: [note(2, "old two"), note(3, "new three")] });
    await saveRewrite(world.db, book.pages[1]!.id, { text: "Two.", notes: [note(3, "old three")] });
    const now = await read(book);
    expect(now.faithfulness).toEqual([note(3, "new three")]);
    expect([now.pages[1]!.text, now.pages[2]!.text]).toEqual(["Two.", "Three."]);
  });

  it("takes every note when the book has never been checked", async () => {
    const { id } = await draftBook(world);
    await saveStory(world.db, id, sampleDraft);
    const book = (await getBook(world.db, id))!;
    await saveRewrite(world.db, book.pages[0]!.id, { text: "One.", notes: [note(5, "five"), note(1, "one")] });
    expect((await read(book)).faithfulness).toEqual([note(1, "one"), note(5, "five")]);
  });

  it("saves only the words of a character-building story", async () => {
    const book = await wholeBook(world, { choices: honestyChoices });
    await saveRewrite(world.db, book.pages[0]!.id, { text: "A blue jar.", notes: null });
    const now = await read(book);
    expect(now.pages[0]!.text).toBe("A blue jar.");
    expect(now.faithfulness).toBeNull();
  });

  it("refuses new words for a Bible story that were not checked, and changes nothing", async () => {
    const book = await wholeBook(world);
    const rewrite = { text: "One.", notes: null };
    await expect(saveRewrite(world.db, book.pages[0]!.id, rewrite)).rejects.toMatchObject({ code: "not_allowed" });
    expect((await read(book)).pages).toEqual(book.pages);
  });
});

describe("restPictures", () => {
  /** A written book with no pictures, so every state can be set. */
  async function written() {
    const { id } = await draftBook(world);
    await saveStory(world.db, id, sampleDraft);
    return (await getBook(world.db, id))!;
  }

  it("puts back only the named parts that were being made", async () => {
    const book = await written();
    for (const page of book.pages.slice(0, 2)) await setPictureState(world.db, page.id, "making");
    await setPictureState(world.db, book.pages[2]!.id, "failed");
    await setPictureState(world.db, book.pages[3]!.id, "blocked");
    for (const each of book.characters) await setCharacterReferenceState(world.db, each.id, "making");
    await setCoverArtState(world.db, book.id, "making");

    await restPictures(world.db, book.id, { characters: [1], cover: false, pages: [1, 3, 4] });
    let now = await read(book);
    expect(now.pages.map((page) => page.pictureState)).toEqual([
      "waiting",
      "making",
      "failed",
      "blocked",
      "waiting",
      "waiting",
    ]);
    expect(now.characters.map((each) => each.referenceState)).toEqual(["waiting", "making"]);
    expect(now.cover.artState).toBe("making");

    await restPictures(world.db, book.id, { characters: [], cover: true, pages: [] });
    now = await read(book);
    expect(now.cover.artState).toBe("waiting");
    expect(now.pages[1]!.pictureState).toBe("making");
  });

  it("leaves ready pictures, their approval, and the approved book alone", async () => {
    const book = await wholeBook(world, { state: "approved" });
    await restPictures(world.db, book.id, { characters: [1, 2], cover: true, pages: [1, 2, 3, 4, 5, 6] });
    expect({ ...(await read(book)), updatedAt: null }).toEqual({ ...book, updatedAt: null });
  });
});
