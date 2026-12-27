import { eq } from "drizzle-orm";
import { seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { accounts, jobs } from "@swistory/shared/db/schema";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { getBook, setPageWords, setPictureState } from "@swistory/story-engine/store";
import { addJob, newAccount, setState, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import {
  changeCharacters,
  continueBook,
  deleteStoryBook,
  drawMissingPictures,
  makeNewCover,
  makeNewPicture,
  makeVoices,
  readBook,
  rewriteWords,
  stopMaking,
} from "./book-actions";
import { readShown } from "./book-shown";

const getClaims = vi.fn();
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("next/navigation", () => import("@/testing/navigation"));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-swistory-path": "/books" }) }));
vi.mock("./book-shown", async (original) => {
  const real = await original<typeof import("./book-shown")>();
  return { ...real, readShown: vi.fn(real.readShown) };
});

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));
const triggerRuns = { start: vi.fn(), cancel: vi.fn(), look: vi.fn() };
vi.mock("@swistory/shared/env", async (original) => ({
  ...(await original<typeof import("@swistory/shared/env")>()),
  triggerConfigured: () => true,
}));
vi.mock("@/trigger/runs", async (original) => ({
  ...(await original<typeof import("@/trigger/runs")>()),
  get triggerRuns() {
    return triggerRuns;
  },
}));

openTestDb();

async function signIn() {
  const id = await newAccount();
  const agreed = {
    termsVersion: TERMS_VERSION,
    termsAcceptedAt: new Date(),
    privacyVersion: PRIVACY_VERSION,
    privacyAcceptedAt: new Date(),
  };
  await testDb().db.update(accounts).set(agreed).where(eq(accounts.id, id));
  getClaims.mockResolvedValue({ sub: id, email: "parent@example.com", amr: undefined });
  return id;
}

let runs = 0;
beforeEach(() => {
  vi.clearAllMocks();
  triggerRuns.start.mockImplementation(async () => `run_action_${++runs}`);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("readBook", () => {
  it("shows a book of the account's own", async () => {
    const { id } = await wholeBook(await signIn());

    expect(await readBook({ bookId: id })).toMatchObject({ status: "shown", shown: { book: { id } } });
  });

  it("goes to My books for another account's book", async () => {
    const { id } = await wholeBook(await newAccount());
    await signIn();

    expect(await redirectFrom(() => readBook({ bookId: id }))).toBe("/books");
  });

  it("answers an error for input that names no book", async () => {
    await signIn();

    expect(await readBook({ bookId: "nothing" })).toEqual({ status: "error" });
  });

  it("answers an error and logs one code when the read throws", async () => {
    await signIn();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(readShown).mockRejectedValueOnce(Object.assign(new Error("the words of the book"), { code: "08006" }));

    expect(await readBook({ bookId: crypto.randomUUID() })).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Reading a book failed:", "08006"]]);
  });
});

const ONE = { credits: 1, kind: "picture" } as const;
const kindsOf = async (bookId: string) =>
  (await testDb().db.select().from(jobs).where(eq(jobs.bookId, bookId))).map((job) => job.kind);

async function mine() {
  await seedPlaceholderPrices(testDb().db);
  return wholeBook(await signIn());
}

describe("the buttons that start work", () => {
  it("starts a new picture, new words, and a new cover", async () => {
    const { id: bookId } = await mine();

    expect(await makeNewPicture({ bookId, pageNumber: 1, shownCost: ONE })).toEqual({ status: "started" });
    expect(await rewriteWords({ bookId, pageNumber: 2, shownCost: ONE })).toEqual({ status: "started" });
    expect(await makeNewCover({ bookId, shownCost: ONE })).toEqual({ status: "started" });
    expect(await kindsOf(bookId)).toEqual(["page_picture", "page_words", "cover"]);
    expect(revalidatePath).toHaveBeenCalledWith("/books");
  });

  it("draws the missing pictures, and makes the voices", async () => {
    const first = await mine();
    await setPictureState(testDb().db, first.pages[0]!.id, "failed");
    expect(await drawMissingPictures({ bookId: first.id })).toEqual({ status: "started" });

    expect(await makeVoices({ bookId: first.id })).toEqual({ status: "busy" });

    const second = await mine();
    await setPageWords(testDb().db, second.pages[0]!.id, "The sheep ran home.");
    expect(await makeVoices({ bookId: second.id })).toEqual({ status: "started" });
    expect(await kindsOf(second.id)).toEqual(["narration"]);
  });

  it("carries on a stopped book", async () => {
    const book = await mine();
    await setPictureState(testDb().db, book.pages[0]!.id, "failed");
    await addJob(book, { kind: "book", state: "cancelled", progress: { picturesStarted: true } });
    await setState(book.id, "failed");

    expect(await continueBook({ bookId: book.id, shownCost: null })).toEqual({ status: "started" });
  });

  it("goes to the book when its characters are being drawn again", async () => {
    const book = await mine();
    const changes = [{ characterId: book.characters[0]!.id, description: "Wears a red hat." }];

    expect(await redirectFrom(() => changeCharacters({ bookId: book.id, changes, shownCost: ONE }))).toBe(
      `/books/${book.id}`,
    );
    expect(await kindsOf(book.id)).toEqual(["characters"]);
  });

  it("takes a name with spaces around it as the same name", async () => {
    const book = await mine();
    const { id: characterId, name, description } = book.characters[0]!;
    const changes = [{ characterId, name: ` ${name} `, description }];

    expect(await changeCharacters({ bookId: book.id, changes, shownCost: ONE })).toEqual({ status: "look_again" });
    expect(await kindsOf(book.id)).toEqual([]);
  });

  it("answers an error for input it does not take, and starts nothing", async () => {
    const book = await mine();
    const bookId = book.id;
    const characterId = book.characters[0]!.id;

    expect(await makeNewPicture({ bookId, pageNumber: 0, shownCost: ONE })).toEqual({ status: "error" });
    expect(await rewriteWords({ bookId: "nothing", pageNumber: 1, shownCost: ONE })).toEqual({ status: "error" });
    expect(await makeNewCover({ bookId } as never)).toEqual({ status: "error" });
    expect(await continueBook({ bookId, shownCost: { credits: 1.5, kind: "picture" } })).toEqual({ status: "error" });
    expect(await drawMissingPictures({ bookId: "" })).toEqual({ status: "error" });
    expect(await makeVoices({ bookId: "" })).toEqual({ status: "error" });
    const blank = [{ characterId, name: " ", description: "A look." }];
    expect(await changeCharacters({ bookId, changes: blank, shownCost: ONE })).toEqual({ status: "error" });
    expect(await changeCharacters({ bookId, changes: [{ characterId }], shownCost: ONE })).toEqual({ status: "error" });
    expect(await stopMaking({ bookId } as never)).toEqual({ status: "error" });
    expect(await deleteStoryBook({ bookId: "" })).toEqual({ status: "error" });
    expect(await kindsOf(bookId)).toEqual([]);
  });

  it("starts nothing on another account's book", async () => {
    const { id: bookId } = await wholeBook(await newAccount());
    await signIn();
    await seedPlaceholderPrices(testDb().db);

    expect(await makeNewPicture({ bookId, pageNumber: 1, shownCost: ONE })).toEqual({ status: "look_again" });
    expect(await stopMaking({ bookId, creditsBack: true })).toEqual({ status: "look_again" });
    expect(await deleteStoryBook({ bookId })).toEqual({ status: "gone" });
    expect(await kindsOf(bookId)).toEqual([]);
    expect(await getBook(testDb().db, bookId)).not.toBeNull();
  });
});

describe("stopMaking and deleteStoryBook", () => {
  it("stops the making", async () => {
    const book = await mine();
    await addJob(book, { kind: "book", state: "running", progress: { picturesStarted: true } });
    await setState(book.id, "making");

    expect(await stopMaking({ bookId: book.id, creditsBack: false })).toEqual({ status: "stopped" });
    expect(revalidatePath).toHaveBeenCalledWith("/books");
  });

  it("deletes the book and goes to My books", async () => {
    const { id: bookId } = await mine();

    expect(await redirectFrom(() => deleteStoryBook({ bookId }))).toBe("/books");
    expect(revalidatePath).toHaveBeenCalledWith("/books");
    expect(await getBook(testDb().db, bookId)).toBeNull();
  });
});
