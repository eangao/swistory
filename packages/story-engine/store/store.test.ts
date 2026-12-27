import { accounts, books, characters, jobs, narrations, pages } from "@swistory/shared/db/schema";
import { addAuthUser, createTestDb, type TestDb } from "@swistory/shared/db/testing";
import { createMemoryStore } from "@swistory/shared/storage";
import { eq } from "drizzle-orm";
import { toBookView, type Book, type BookChoices, type FileRef } from "../contract";
import { resolveProvider } from "../providers";
import { honestyDraft, sampleDraft } from "../sample/book";
import {
  approveAll,
  approveCover,
  approvePage,
  bookFileKey,
  createBook,
  deleteBook,
  ensureAccount,
  getApprovedBook,
  getBook,
  listApprovedBooks,
  listBooks,
  saveNarration,
  saveStory,
  setBookState,
  setCharacter,
  setCharacterReference,
  setCharacterReferenceState,
  setChoices,
  setCoverArt,
  setCoverArtState,
  setCoverTitle,
  setFaithfulness,
  setPagePicture,
  setPageWords,
  setPictureState,
  setQuestions,
  setTapTarget,
  setTitle,
  setVisibility,
} from ".";

let test: TestDb;
let owner: string;

beforeAll(async () => {
  test = await createTestDb();
});

beforeEach(async () => {
  owner = await newOwner();
});

afterAll(async () => {
  await test.close();
});

async function newOwner() {
  const id = await addAuthUser(test.client);
  await ensureAccount(test.db, { id, email: "parent@example.com" });
  return id;
}

const choices: BookChoices = {
  kind: "bible",
  idea: "the lost sheep story, make it gentle",
  storyPlan: "A plan.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  ageBand: "3-5",
  pageCount: 6,
  styleId: "soft-watercolor",
  translation: "web",
};

const picture = (name: string): FileRef => ({ key: `books/x/${name}.png`, mimeType: "image/png", width: 4, height: 3 });
const sound = (name: string): FileRef => ({ key: `books/x/${name}.mp3`, mimeType: "audio/mpeg", width: null, height: null });

const read = async (id: string) => (await getBook(test.db, id))!;

/** A book whose story is written and whose job is running. */
async function written() {
  const { id } = await createBook(test.db, owner, choices);
  await setBookState(test.db, id, "making");
  await saveStory(test.db, id, sampleDraft);
  return read(id);
}

/** A whole book ready to check: every picture made, nothing approved. */
async function inReview(): Promise<Book> {
  const book = await written();
  for (const page of book.pages) await setPagePicture(test.db, page.id, picture(`${book.id}-${page.pageNumber}`));
  for (const each of book.characters) await setCharacterReference(test.db, each.id, picture(`${book.id}-${each.id}`));
  await setCoverArt(test.db, book.id, picture(`${book.id}-cover`));
  await setBookState(test.db, book.id, "in_review");
  return read(book.id);
}

async function approved(): Promise<Book> {
  const book = await inReview();
  await approveAll(test.db, book.id, book);
  return read(book.id);
}

describe("ensureAccount", () => {
  it("makes the row once and leaves an existing one alone", async () => {
    await test.db.update(accounts).set({ displayName: "Ana" }).where(eq(accounts.id, owner));
    await ensureAccount(test.db, { id: owner, email: "other@example.com" });
    const rows = await test.db.select().from(accounts).where(eq(accounts.id, owner));
    expect(rows).toMatchObject([{ email: "parent@example.com", displayName: "Ana", pictureCredits: 0 }]);
  });
});

describe("a new book", () => {
  it("is a draft with what the grown-up chose and nothing else", async () => {
    const book = await createBook(test.db, owner, choices);
    expect(book).toMatchObject({
      ...choices,
      ownerId: owner,
      state: "draft",
      visibility: "only_me",
      language: "en",
      title: "",
      closingVerseRef: null,
      questions: [],
      faithfulness: null,
      characters: [],
      pages: [],
      cover: { art: null, artState: "waiting", titled: null, approved: false },
    });
    expect(await read(book.id)).toEqual(book);
  });

  it("a character-building book can be saved before its closing verse is known", async () => {
    const book = await createBook(test.db, owner, {
      ...choices,
      kind: "character",
      scriptureRef: null,
      value: "honesty",
    });
    expect(await read(book.id)).toMatchObject({ kind: "character", value: "honesty", closingVerseRef: null });
  });

  it("refuses choices that do not fit the contract", async () => {
    await expect(createBook(test.db, owner, { ...choices, scriptureRef: null })).rejects.toThrow();
  });
});

const otherChoices: BookChoices = {
  kind: "character",
  idea: "a girl who tells the truth about a broken jar",
  storyPlan: "Another plan.",
  scriptureRef: null,
  value: "Honesty",
  ageBand: "9-12",
  pageCount: 10,
  styleId: "crayon-drawing",
  translation: "kjv",
};

describe("setChoices", () => {
  it("replaces every choice of a draft, which stays a draft and moves to the top", async () => {
    const { id } = await createBook(test.db, owner, choices);
    await createBook(test.db, owner, choices);

    await setChoices(test.db, id, otherChoices);

    expect(await read(id)).toMatchObject({ ...otherChoices, state: "draft" });
    expect((await listBooks(test.db, owner))[0]!.id).toBe(id);
  });

  it.each(["making", "failed", "in_review", "approved"] as const)("refuses a book that is %s", async (state) => {
    const { id } = await createBook(test.db, owner, choices);
    const approvedAt = state === "approved" ? new Date() : null;
    await test.db.update(books).set({ state, approvedAt }).where(eq(books.id, id));
    const before = await test.db.select().from(books).where(eq(books.id, id));

    await expect(setChoices(test.db, id, otherChoices)).rejects.toMatchObject({ code: "not_allowed" });
    expect(await test.db.select().from(books).where(eq(books.id, id))).toEqual(before);
  });

  it("refuses choices that do not fit the contract", async () => {
    const book = await createBook(test.db, owner, choices);

    await expect(setChoices(test.db, book.id, { ...choices, scriptureRef: null })).rejects.toThrow();
    expect(await read(book.id)).toEqual(book);
  });

  it("refuses a book that is not there", async () => {
    await expect(setChoices(test.db, crypto.randomUUID(), choices)).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("saveStory", () => {
  it("writes the draft into the book, each picture waiting", async () => {
    const book = await written();
    expect(book).toMatchObject({
      title: sampleDraft.title,
      questions: sampleDraft.questions,
      cover: { illustrationPrompt: sampleDraft.cover.illustrationPrompt, artState: "waiting" },
    });
    expect(book.characters.map(({ name, position }) => [name, position])).toEqual([
      ["The shepherd", 1],
      ["The little sheep", 2],
    ]);
    expect(book.pages.map((page) => [page.pageNumber, page.text, page.pictureState])).toEqual(
      sampleDraft.pages.map((page, i) => [i + 1, page.text, "waiting"]),
    );
    expect(book.pages[0]!.tapTarget).toEqual({ ...sampleDraft.pages[0]!.tapTarget, spot: null });
  });

  it("refuses a draft of another kind or length and changes nothing", async () => {
    const { id } = await createBook(test.db, owner, choices);
    await expect(saveStory(test.db, id, honestyDraft)).rejects.toThrow();
    await expect(saveStory(test.db, id, { ...sampleDraft, pages: sampleDraft.pages.slice(1) })).rejects.toThrow();
    expect((await read(id)).pages).toEqual([]);
  });

  it("a second story replaces the first: nothing stays approved, and it says which files are left over", async () => {
    const book = await approved();
    await setCoverTitle(test.db, book.id, { titled: picture("titled"), titlePosition: "top", showReference: true });
    await setFaithfulness(test.db, book.id, [{ pageNumber: 2, note: "Added." }]);
    await saveNarration(test.db, book.pages[0]!.id, narration(book.pages[0]!.text));

    const unused = await saveStory(test.db, book.id, { ...sampleDraft, title: "Again" });

    expect(unused.map((file) => file.key).sort()).toEqual(
      [
        ...book.pages.map((page) => page.picture!.key),
        ...book.characters.map((each) => each.reference!.key),
        book.cover.art!.key,
        picture("titled").key,
        sound("voice").key,
      ].sort(),
    );
    const again = await read(book.id);
    expect(again).toMatchObject({ title: "Again", state: "in_review", faithfulness: null });
    expect(again.pages).toHaveLength(6);
    expect(again.pages.some((page) => page.approved || page.picture || page.narrations.length)).toBe(false);
    expect(again.cover).toMatchObject({ art: null, titled: null, artState: "waiting", approved: false });
  });
});

const emptyCover = { art: null, titled: null, titlePosition: "top", showReference: false } as const;

const narration = (text: string, over: { voiceId?: string; audio?: FileRef } = {}) => ({
  voiceId: "sample",
  audio: sound("voice"),
  durationMs: 1000,
  words: [{ text: "One", startMs: 0, endMs: 500 }],
  text,
  ...over,
});

describe("reading", () => {
  it("another grown-up's book is not there", async () => {
    const book = await written();
    expect(await getBook(test.db, book.id, { ownerId: owner })).not.toBeNull();
    expect(await getBook(test.db, book.id, { ownerId: await newOwner() })).toBeNull();
    expect(await getBook(test.db, "00000000-0000-4000-8000-000000000000")).toBeNull();
    // As it comes from an address somebody typed.
    expect(await getBook(test.db, "not-an-id")).toBeNull();
    expect(await getApprovedBook(test.db, "not-an-id")).toBeNull();
  });

  it("an owner nobody knows owns nothing", async () => {
    const book = await written();
    const session: { id?: string } = {};
    expect(await getBook(test.db, book.id, { ownerId: session.id })).toBeNull();
  });

  it("an approved book does not carry the characters' reference pictures, which nobody approves", async () => {
    const book = await approved();
    await setCharacterReference(test.db, book.characters[0]!.id, picture("unseen"));
    const shown = (await getApprovedBook(test.db, book.id))!;
    expect(shown.characters.map((each) => each.name)).toEqual(book.characters.map((each) => each.name));
    expect(shown.characters.map((each) => each.reference)).toEqual([null, null]);
    expect((await read(book.id)).characters[0]!.reference).toEqual(picture("unseen"));
  });

  // One statement sees one moment, so a job writing at the same time cannot give half a book.
  it("a whole book is one statement", async () => {
    const book = await written();
    const query = vi.spyOn(test.client, "query");
    await getBook(test.db, book.id);
    expect(query).toHaveBeenCalledTimes(1);
    query.mockRestore();
  });

  it("My books has every book of the owner, the last changed first, with how far each is", async () => {
    const first = await inReview();
    const second = await createBook(test.db, owner, choices);
    await approvePage(test.db, first.pages[0]!.id, first.pages[0]!);
    await approvePage(test.db, first.pages[1]!.id, first.pages[1]!);

    const list = await listBooks(test.db, owner);
    expect(list.map((book) => book.id)).toEqual([first.id, second.id]);
    expect(list[0]).toMatchObject({
      title: sampleDraft.title,
      kind: "bible",
      state: "in_review",
      pageCount: 6,
      approvedPages: 2,
      cover: { art: first.cover.art, artState: "ready" },
    });
    expect(list[1]).toMatchObject({ title: "", state: "draft", approvedPages: 0 });
    expect(await listBooks(test.db, await newOwner())).toEqual([]);
  });

  it("Our books has only the approved ones", async () => {
    const done = await approved();
    await inReview();
    expect((await listApprovedBooks(test.db, owner)).map((book) => book.id)).toEqual([done.id]);
  });
});

describe("approval", () => {
  it("refuses a part whose picture is not ready", async () => {
    const book = await written();
    await expect(approvePage(test.db, book.pages[0]!.id, book.pages[0]!)).rejects.toMatchObject({ code: "not_ready" });
    await expect(approveCover(test.db, book.id, book)).rejects.toMatchObject({ code: "not_ready" });
    expect((await read(book.id)).pages[0]!.approved).toBe(false);
  });

  it("the last approval makes the book approved, and not before", async () => {
    const book = await inReview();
    for (const page of book.pages) await approvePage(test.db, page.id, page);
    expect(await read(book.id)).toMatchObject({ state: "in_review" });
    expect(await getApprovedBook(test.db, book.id)).toBeNull();
    await approveCover(test.db, book.id, book);
    expect(await read(book.id)).toMatchObject({ state: "approved" });
    expect((await getApprovedBook(test.db, book.id))!.id).toBe(book.id);
  });

  it("a page can be approved while the rest is still being made, and the book stays making", async () => {
    const book = await written();
    await setPagePicture(test.db, book.pages[0]!.id, picture("one"));
    await approvePage(test.db, book.pages[0]!.id, (await read(book.id)).pages[0]!);
    expect(await read(book.id)).toMatchObject({ state: "making" });
  });

  it("approveAll approves everything, or nothing when one picture is not ready", async () => {
    const book = await inReview();
    await setPictureState(test.db, book.pages[5]!.id, "failed");
    await expect(approveAll(test.db, book.id, await read(book.id))).rejects.toMatchObject({ code: "not_ready" });
    const after = await read(book.id);
    expect(after.pages.some((page) => page.approved)).toBe(false);
    expect(after.cover.approved).toBe(false);

    await setPagePicture(test.db, book.pages[5]!.id, picture("six"));
    await approveAll(test.db, book.id, await read(book.id));
    expect(await getApprovedBook(test.db, book.id)).not.toBeNull();
  });

  it("approveAll waits until the job is done", async () => {
    const book = await written();
    await expect(approveAll(test.db, book.id, book)).rejects.toMatchObject({ code: "not_allowed" });
  });

  it("approving an approved book again changes nothing", async () => {
    const book = await approved();
    await approveAll(test.db, book.id, await read(book.id));
    await approvePage(test.db, book.pages[0]!.id, book.pages[0]!);
    expect(await read(book.id)).toMatchObject({ state: "approved" });
  });
});

// The adult looks at one picture, a job saves another, and then they press Approve.
describe("approving what has changed since it was seen", () => {
  type Change = [string, (book: Book) => Promise<unknown>];

  const pageChanges: Change[] = [
    ["picture", (book) => setPagePicture(test.db, book.pages[0]!.id, picture("unseen"))],
    ["words", (book) => setPageWords(test.db, book.pages[0]!.id, "Unseen words.")],
    [
      "tap target",
      (book) => setTapTarget(test.db, book.pages[0]!.id, { label: "the hill", object: "a hill", spot: null }),
    ],
  ];
  it.each(pageChanges)("a page's %s: refused, and nothing is approved", async (_name, change) => {
    const seen = await inReview();
    await change(seen);
    const page = seen.pages[0]!;
    await expect(approvePage(test.db, page.id, page)).rejects.toMatchObject({ code: "changed" });
    await expect(approveAll(test.db, seen.id, seen)).rejects.toMatchObject({ code: "changed" });
    const after = await read(seen.id);
    expect([after.cover, ...after.pages].some((part) => part.approved)).toBe(false);
  });

  const coverChanges: Change[] = [
    ["art", (book) => setCoverArt(test.db, book.id, picture("unseen"))],
    ["title", (book) => setTitle(test.db, book.id, "Unseen")],
    [
      "drawn title",
      (book) => setCoverTitle(test.db, book.id, { ...emptyCover, titled: picture("unseen") }),
    ],
  ];
  it.each(coverChanges)("the cover's %s: refused, and nothing is approved", async (_name, change) => {
    const seen = await inReview();
    await change(seen);
    await expect(approveCover(test.db, seen.id, seen)).rejects.toMatchObject({ code: "changed" });
    await expect(approveAll(test.db, seen.id, seen)).rejects.toMatchObject({ code: "changed" });
    const after = await read(seen.id);
    expect([after.cover, ...after.pages].some((part) => part.approved)).toBe(false);
  });

  it("a book as a screen has it can be handed back", async () => {
    const book = await inReview();
    await approveAll(test.db, book.id, await toBookView(book, (key) => `/files/${key}`));
    expect(await read(book.id)).toMatchObject({ state: "approved" });
  });
});

describe("a change to an approved book", () => {
  type Change = [string, (book: Book) => Promise<unknown>];
  const db = () => test.db;

  const pageChanges: Change[] = [
    ["new words", (book) => setPageWords(db(), book.pages[2]!.id, "New words.")],
    ["a new picture", (book) => setPagePicture(db(), book.pages[2]!.id, picture("new"))],
    ["a picture being made again", (book) => setPictureState(db(), book.pages[2]!.id, "making")],
    [
      "a new tap target",
      (book) => setTapTarget(db(), book.pages[2]!.id, { label: "the hill", object: "a hill", spot: null }),
    ],
  ];

  it.each(pageChanges)("%s unapproves that page alone, and the book leaves every shelf", async (_name, change) => {
    const book = await approved();
    await change(book);

    const after = await read(book.id);
    expect(after.state).toBe("in_review");
    expect(after.pages.map((page) => page.approved)).toEqual([true, true, false, true, true, true]);
    expect(after.cover.approved).toBe(true);
    expect(await getApprovedBook(test.db, book.id)).toBeNull();
    expect(await listApprovedBooks(test.db, owner)).toEqual([]);
  });

  const coverChanges: Change[] = [
    ["a new title", (book) => setTitle(db(), book.id, "The Lost Sheep")],
    ["new cover art", (book) => setCoverArt(db(), book.id, picture("art"))],
    ["art being made again", (book) => setCoverArtState(db(), book.id, "making")],
    [
      "a newly drawn title",
      (book) => setCoverTitle(db(), book.id, { titled: picture("t"), titlePosition: "bottom", showReference: false }),
    ],
  ];

  it.each(coverChanges)("%s unapproves the cover alone, and the book leaves every shelf", async (_name, change) => {
    const book = await approved();
    await change(book);

    const after = await read(book.id);
    expect(after.state).toBe("in_review");
    expect(after.pages.every((page) => page.approved)).toBe(true);
    expect(after.cover.approved).toBe(false);
    expect(await getApprovedBook(test.db, book.id)).toBeNull();
  });

  const quietChanges: Change[] = [
    ["the questions", (book) => setQuestions(db(), book.id, ["Who looks after you?"])],
    ["who can see it", (book) => setVisibility(db(), book.id, "private_link")],
    ["the faithfulness list", (book) => setFaithfulness(db(), book.id, [])],
    ["a character", (book) => setCharacter(db(), book.characters[0]!.id, { name: "Sam", description: "Tall." })],
    ["a character's reference", (book) => setCharacterReference(db(), book.characters[0]!.id, picture("ref"))],
    ["a narration", (book) => saveNarration(db(), book.pages[0]!.id, narration(book.pages[0]!.text))],
  ];

  it.each(quietChanges)("%s unapproves nothing", async (_name, change) => {
    const book = await approved();
    await change(book);
    expect(await getApprovedBook(test.db, book.id)).not.toBeNull();
  });

  it("is approved again once that part is", async () => {
    const book = await approved();
    await setPageWords(test.db, book.pages[2]!.id, "New words.");
    await approvePage(test.db, book.pages[2]!.id, (await read(book.id)).pages[2]!);
    expect((await getApprovedBook(test.db, book.id))!.pages[2]!.text).toBe("New words.");
  });
});

describe("the single changes", () => {
  it("words longer than the band allows are refused", async () => {
    const book = await written();
    await expect(setPageWords(test.db, book.pages[0]!.id, Array(26).fill("word").join(" "))).rejects.toThrow("25");
    expect((await read(book.id)).pages[0]!.text).toBe(sampleDraft.pages[0]!.text);
  });

  it("a new picture is ready, clears the spot, and says which file it replaced", async () => {
    const book = await inReview();
    const page = book.pages[0]!;
    await setTapTarget(test.db, page.id, { ...page.tapTarget, spot: { x: 0.25, y: 0.1, radius: 0.3 } });
    expect((await read(book.id)).pages[0]!.tapTarget.spot).toEqual({ x: 0.25, y: 0.1, radius: 0.3 });

    expect(await setPagePicture(test.db, page.id, picture("new"))).toEqual([page.picture]);
    expect((await read(book.id)).pages[0]).toMatchObject({
      picture: picture("new"),
      pictureState: "ready",
      tapTarget: { label: page.tapTarget.label, spot: null },
    });
  });

  it("saving the same picture again leaves nothing over, so a retry removes no file in use", async () => {
    const book = await inReview();
    expect(await setPagePicture(test.db, book.pages[0]!.id, book.pages[0]!.picture!)).toEqual([]);
  });

  it("the old picture stays while a new one is made", async () => {
    const book = await inReview();
    await setPictureState(test.db, book.pages[0]!.id, "making");
    expect((await read(book.id)).pages[0]).toMatchObject({ picture: book.pages[0]!.picture, pictureState: "making" });
  });

  it("a picture that is not there cannot be called ready", async () => {
    const book = await written();
    await expect(setPictureState(test.db, book.pages[0]!.id, "ready")).rejects.toMatchObject({ code: "not_ready" });
    await expect(setCoverArtState(test.db, book.id, "ready")).rejects.toMatchObject({ code: "not_ready" });
    await expect(setCharacterReferenceState(test.db, book.characters[0]!.id, "ready")).rejects.toMatchObject({
      code: "not_ready",
    });
  });

  it("a cover and a character can fail or be refused too", async () => {
    const book = await written();
    await setCoverArtState(test.db, book.id, "blocked");
    await setCharacterReferenceState(test.db, book.characters[1]!.id, "failed");
    const after = await read(book.id);
    expect(after.cover.artState).toBe("blocked");
    expect(after.characters.map((each) => each.referenceState)).toEqual(["waiting", "failed"]);
  });

  it("a new title or new art drops the drawn title, which no longer fits", async () => {
    const book = await inReview();
    const titled = { titled: picture("titled"), titlePosition: "bottom", showReference: false } as const;
    await setCoverTitle(test.db, book.id, titled);
    expect((await read(book.id)).cover).toMatchObject(titled);
    expect(await setTitle(test.db, book.id, "New")).toEqual([picture("titled")]);
    expect((await read(book.id)).cover).toMatchObject({ titled: null, titlePosition: "bottom" });

    await setCoverTitle(test.db, book.id, titled);
    expect(await setCoverArt(test.db, book.id, picture("art"))).toEqual([book.cover.art, picture("titled")]);
    expect((await read(book.id)).cover).toMatchObject({ art: picture("art"), artState: "ready", titled: null });
  });

  it("a character's name and look change in place", async () => {
    const book = await inReview();
    await setCharacter(test.db, book.characters[0]!.id, { name: "Sam", description: "Tall." });
    expect((await read(book.id)).characters[0]).toMatchObject({
      name: "Sam",
      description: "Tall.",
      reference: book.characters[0]!.reference,
    });
  });

  it("a character-building story has no faithfulness list, and a note names a real page", async () => {
    const other = await createBook(test.db, owner, { ...choices, kind: "character", scriptureRef: null, value: "honesty" });
    await expect(setFaithfulness(test.db, other.id, [])).rejects.toMatchObject({ code: "not_allowed" });
    const book = await written();
    await expect(setFaithfulness(test.db, book.id, [{ pageNumber: 7, note: "Added." }])).rejects.toThrow();
  });

  it("empty words, an empty title, and no questions are refused", async () => {
    const book = await written();
    await expect(setPageWords(test.db, book.pages[0]!.id, " ")).rejects.toThrow();
    await expect(setTitle(test.db, book.id, "")).rejects.toThrow();
    await expect(setQuestions(test.db, book.id, [])).rejects.toThrow();
  });

  it("what is not there is said to be not there", async () => {
    const none = "00000000-0000-4000-8000-000000000000";
    for (const attempt of [
      () => setPageWords(test.db, none, "Words."),
      () => setTitle(test.db, none, "Title"),
      () => setCharacter(test.db, none, { name: "Sam", description: "Tall." }),
      () => approveAll(test.db, none, { title: "Title", cover: emptyCover, pages: [] }),
      () => saveNarration(test.db, none, narration("One")),
      () => deleteBook(test.db, createMemoryStore(), none),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ code: "not_found" });
    }
  });
});

describe("the book's states", () => {
  it("move only the way the design says", async () => {
    const { id } = await createBook(test.db, owner, choices);
    const refused = (state: Book["state"]) =>
      expect(setBookState(test.db, id, state), state).rejects.toMatchObject({ code: "not_allowed" });

    await refused("in_review");
    await refused("approved");
    await refused("failed");
    await setBookState(test.db, id, "making");
    await refused("draft");
    await setBookState(test.db, id, "failed");
    await refused("in_review");
    await setBookState(test.db, id, "making");
    // A worker that starts again may say so twice.
    await setBookState(test.db, id, "making");
    expect(await read(id)).toMatchObject({ state: "making" });
  });

  it("a book with no story cannot be put up for review", async () => {
    const { id } = await createBook(test.db, owner, choices);
    await setBookState(test.db, id, "making");
    await expect(setBookState(test.db, id, "in_review")).rejects.toMatchObject({ code: "not_ready" });
  });

  it("a book becomes approved only with every part approved", async () => {
    const book = await inReview();
    await expect(setBookState(test.db, book.id, "approved")).rejects.toMatchObject({ code: "not_ready" });
  });
});

describe("narration", () => {
  it("is kept once per voice; the second one replaces the first and says which file it replaced", async () => {
    const page = (await written()).pages[0]!;
    expect(await saveNarration(test.db, page.id, narration(page.text))).toEqual([]);
    await saveNarration(test.db, page.id, narration(page.text, { voiceId: "other", audio: sound("other") }));
    expect(await saveNarration(test.db, page.id, narration(page.text, { audio: sound("again") }))).toEqual([
      sound("voice"),
    ]);
    const rows = await test.db.select().from(narrations).where(eq(narrations.pageId, page.id));
    expect(rows.map((row) => row.audioKey).sort()).toEqual([sound("again").key, sound("other").key]);
  });

  it("is stale once the page's words change, and fresh again if they change back", async () => {
    const book = await written();
    const page = book.pages[0]!;
    const stale = async () => (await read(book.id)).pages[0]!.narrations.map((each) => each.stale);
    await saveNarration(test.db, page.id, narration(page.text));
    expect(await stale()).toEqual([false]);
    await setPageWords(test.db, page.id, "New words.");
    expect(await stale()).toEqual([true]);
    await setPageWords(test.db, page.id, page.text);
    expect(await stale()).toEqual([false]);
  });

  it("of old words that arrives late does not replace the fresh one", async () => {
    const book = await written();
    const page = book.pages[0]!;
    await setPageWords(test.db, page.id, "New words.");
    await saveNarration(test.db, page.id, narration("New words.", { audio: sound("fresh") }));
    expect(await saveNarration(test.db, page.id, narration(page.text, { audio: sound("late") }))).toEqual([
      sound("late"),
    ]);
    expect((await read(book.id)).pages[0]!.narrations).toMatchObject([{ audio: sound("fresh"), stale: false }]);
  });

  it("made from words that changed meanwhile is stale from the start", async () => {
    const book = await written();
    const page = book.pages[0]!;
    await setPageWords(test.db, page.id, "New words.");
    await saveNarration(test.db, page.id, narration(page.text));
    expect((await read(book.id)).pages[0]!.narrations[0]!.stale).toBe(true);
  });
});

describe("a character-building story of ten pages", () => {
  it("is saved and read back like any other", async () => {
    const book = await createBook(test.db, owner, {
      ...choices,
      kind: "character",
      scriptureRef: null,
      value: "honesty",
      pageCount: 10,
    });
    const story = await resolveProvider("story", {}).writeStory(
      { kind: "character", plan: "A plan.", ageBand: "3-5", pageCount: 10, scriptureRef: null, passageText: null },
      {},
    );
    await saveStory(test.db, book.id, story.output);

    const after = await read(book.id);
    expect(after).toMatchObject({ scriptureRef: null, value: "honesty", closingVerseRef: "Ephesians 4:25" });
    expect(after.pages.map((page) => page.text)).toEqual(story.output.pages.map((page) => page.text));
    expect(after.pages).toHaveLength(10);
  });
});

describe("deleteBook", () => {
  it("removes the rows and every file, and touches no other book", async () => {
    const files = createMemoryStore();
    const [mine, other] = [await inReview(), await inReview()];
    await saveNarration(test.db, mine.pages[0]!.id, narration(mine.pages[0]!.text));
    await setCoverTitle(test.db, mine.id, { titled: picture("t"), titlePosition: "top", showReference: true });
    await test.db.insert(jobs).values({ accountId: owner, bookId: mine.id, kind: "book" });
    const keysOf = (book: Book) => [
      book.cover.art!.key,
      ...book.pages.map((page) => page.picture!.key),
      ...book.characters.map((each) => each.reference!.key),
    ];
    const gone = [...keysOf(mine), sound("voice").key, picture("t").key];
    for (const key of [...gone, ...keysOf(other)]) await files.put(key, new Uint8Array([1]), "image/png");

    await deleteBook(test.db, files, mine.id);

    expect(await getBook(test.db, mine.id)).toBeNull();
    for (const table of [pages, characters, jobs]) {
      expect(await test.db.$count(table, eq(table.bookId, mine.id))).toBe(0);
    }
    for (const key of gone) expect(await files.get(key), key).toBeNull();
    for (const key of keysOf(other)) expect(await files.get(key), key).not.toBeNull();
    expect(await getBook(test.db, other.id)).not.toBeNull();
  });

  it("tries every file even when one cannot be removed, and then says so", async () => {
    const book = await inReview();
    const removed: string[] = [];
    const files = {
      ...createMemoryStore(),
      remove: async (key: string) => {
        if (key === book.cover.art!.key) throw new Error("down");
        removed.push(key);
      },
    };
    await expect(deleteBook(test.db, files, book.id)).rejects.toThrow("1 file");
    expect(removed).toHaveLength(8);
    expect(await getBook(test.db, book.id)).toBeNull();
  });
});

describe("bookFileKey", () => {
  it("is under the book, ends as its type, and is never the same twice", () => {
    const key = bookFileKey("b1", "page-1", "image/png");
    expect(key).toMatch(/^books\/b1\/page-1-[\w-]+\.png$/);
    expect(bookFileKey("b1", "page-1", "image/png")).not.toBe(key);
    expect(bookFileKey("b1", "page-1", "audio/mpeg")).toMatch(/\.mp3$/);
    expect(() => bookFileKey("b1", "page-1", "text/html")).toThrow();
  });
});
