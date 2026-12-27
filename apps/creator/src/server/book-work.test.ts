import { eq } from "drizzle-orm";
import { PRICE_CODES, seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { books, characters, jobs, prices } from "@swistory/shared/db/schema";
import { ProviderError } from "@swistory/story-engine/providers";
import { sampleBook } from "@swistory/story-engine/sample";
import { createBook, getBook, setPageWords, setPictureState } from "@swistory/story-engine/store";
import { addJob, newAccount, setState, wholeBook, type Progress } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import {
  carryOn,
  drawPictures,
  newCover,
  newPicture,
  newWords,
  readAloud,
  redrawCharacters,
  removeBook,
  stopBook,
  type CharacterChange,
  type ShownCost,
} from "./book-work";
import { startBook } from "./making";
import { checkText } from "./plan";

const triggerRuns = { start: vi.fn(), cancel: vi.fn(), look: vi.fn() };
let isConfigured = true;
/** How a file is removed: the real store's way, unless a test says otherwise. */
const files = vi.hoisted(() => ({ remove: null as null | ((key: string) => Promise<void>) }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("@swistory/shared/env", async (original) => ({
  ...(await original<typeof import("@swistory/shared/env")>()),
  triggerConfigured: () => isConfigured,
}));
vi.mock("@/trigger/runs", async (original) => ({
  ...(await original<typeof import("@/trigger/runs")>()),
  get triggerRuns() {
    return triggerRuns;
  },
}));
vi.mock("./plan", async (original) => {
  const real = await original<typeof import("./plan")>();
  return { ...real, checkText: vi.fn(real.checkText) };
});
vi.mock("./book-files", async (original) => {
  const real = await original<typeof import("./book-files")>();
  return {
    ...real,
    bookFiles: () => (files.remove ? { ...real.bookFiles(), remove: files.remove } : real.bookFiles()),
  };
});

openTestDb();

const NOT_ALLOWED = "These words are not ones we can put in a children's book. Change them and try again.";
/** What a button shows with the placeholder prices: 1 in every row. */
const ONE: ShownCost = { credits: 1, kind: "picture" };

let runs = 0;
beforeEach(async () => {
  vi.clearAllMocks();
  isConfigured = true;
  files.remove = null;
  triggerRuns.start.mockImplementation(async () => `run_work_${++runs}`);
  await seedPlaceholderPrices(testDb().db);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const read = async (bookId: string) => (await getBook(testDb().db, bookId))!;
const jobsOf = (bookId: string) => testDb().db.select().from(jobs).where(eq(jobs.bookId, bookId));
const kindsOf = async (bookId: string) => (await jobsOf(bookId)).map((job) => job.kind);

async function own(state: "in_review" | "approved" = "in_review") {
  const accountId = await newAccount();
  const book = await wholeBook(accountId, state);
  return { accountId, bookId: book.id, book };
}

/** Takes one page's picture away, which makes a new one free. */
const losePicture = async (bookId: string, number = 1) =>
  setPictureState(testDb().db, (await read(bookId)).pages[number - 1]!.id, "failed");

const loseCover = (bookId: string) =>
  testDb().db.update(books).set({ coverArtState: "failed" }).where(eq(books.id, bookId));

const setCredits = (code: Code, credits: number) =>
  testDb().db.update(prices).set({ credits }).where(eq(prices.code, code));
const dropPrice = (code: Code) => testDb().db.delete(prices).where(eq(prices.code, code));

type PartKind = Progress["parts"][number]["kind"];
/** The part each kind of job holds. */
const HOLDS = {
  page_picture: "page",
  page_words: "words",
  narration: "voice",
  cover: "cover",
  characters: "character",
  book: "page",
} satisfies Record<string, PartKind>;

/** A job that is still open, on the part of the book its kind holds. */
async function openJob(bookId: string, kind: keyof typeof HOLDS) {
  const book = await read(bookId);
  const onPage = kind === "page_picture" || kind === "page_words" || kind === "narration";
  return addJob(book, {
    kind,
    state: "running",
    pageId: onPage ? book.pages[0]!.id : undefined,
    progress: { parts: [{ kind: HOLDS[kind], number: kind === "cover" ? null : 1, state: "making", code: null }] },
  });
}

type Press = (asked: { accountId: string; bookId: string }, shown: ShownCost) => Promise<{ status: string }>;

type Code = (typeof PRICE_CODES)[number];

/** The three buttons that make one new thing: its job, and the price row its button shows. */
const PRICED: [string, Press, string, Code][] = [
  ["new picture", (by, shown) => newPicture(by.accountId, by.bookId, 1, shown), "page_picture", "cost:new_picture"],
  ["new cover", (by, shown) => newCover(by.accountId, by.bookId, shown), "cover", "cost:new_cover"],
  ["new words", (by, shown) => newWords(by.accountId, by.bookId, 1, shown), "page_words", "cost:rewrite"],
];

describe.each(PRICED)("a priced press: %s", (_name, press, kind, code) => {
  it("starts its job once at the price shown", async () => {
    const asked = await own();

    expect(await press(asked, ONE)).toEqual({ status: "started" });
    expect(await kindsOf(asked.bookId)).toEqual([kind]);
    expect(triggerRuns.start).toHaveBeenCalledOnce();
  });

  it("starts nothing when the button said free and it is charged now", async () => {
    const asked = await own();

    expect(await press(asked, null)).toEqual({ status: "price_changed" });
    expect(await kindsOf(asked.bookId)).toEqual([]);
  });

  it("starts nothing when the price row has changed", async () => {
    const asked = await own();
    await setCredits(code, 2);

    expect(await press(asked, ONE)).toEqual({ status: "price_changed" });
    expect(await press(asked, { credits: 2, kind: "video" })).toEqual({ status: "price_changed" });
    expect(await kindsOf(asked.bookId)).toEqual([]);
  });

  it("starts nothing when there is no price row", async () => {
    const asked = await own();
    await dropPrice(code);

    expect(await press(asked, ONE)).toEqual({ status: "no_price" });
    expect(await kindsOf(asked.bookId)).toEqual([]);
  });

  it("finds no book of another account", async () => {
    const { bookId } = await own();

    expect(await press({ accountId: await newAccount(), bookId }, ONE)).toEqual({ status: "look_again" });
    expect(await kindsOf(bookId)).toEqual([]);
  });

  it("says so when background runs are not switched on", async () => {
    const asked = await own();
    isConfigured = false;

    expect(await press(asked, ONE)).toEqual({ status: "not_switched_on" });
    expect(await kindsOf(asked.bookId)).toEqual([]);
  });
});

describe("a new picture and a new cover", () => {
  it("starts free where there is no picture", async () => {
    const asked = await own();
    await losePicture(asked.bookId);
    await loseCover(asked.bookId);

    expect(await newPicture(asked.accountId, asked.bookId, 1, null)).toEqual({ status: "started" });
    expect(await newCover(asked.accountId, asked.bookId, null)).toEqual({ status: "started" });
    expect(await kindsOf(asked.bookId)).toEqual(["page_picture", "cover"]);
  });

  it("starts nothing when the button showed a price and it is free now", async () => {
    const asked = await own();
    await losePicture(asked.bookId);
    await loseCover(asked.bookId);

    expect(await newPicture(asked.accountId, asked.bookId, 1, ONE)).toEqual({ status: "price_changed" });
    expect(await newCover(asked.accountId, asked.bookId, ONE)).toEqual({ status: "price_changed" });
    expect(await kindsOf(asked.bookId)).toEqual([]);
  });

  it("is busy while a job holds the part, whatever price was shown", async () => {
    const asked = await own();
    await losePicture(asked.bookId);
    await openJob(asked.bookId, "page_picture");
    await openJob(asked.bookId, "cover");

    expect(await newPicture(asked.accountId, asked.bookId, 1, null)).toEqual({ status: "busy" });
    expect(await newPicture(asked.accountId, asked.bookId, 1, ONE)).toEqual({ status: "busy" });
    expect(await newCover(asked.accountId, asked.bookId, ONE)).toEqual({ status: "busy" });
    expect(triggerRuns.start).not.toHaveBeenCalled();
  });

  it("asks for a new look at a page that is not there", async () => {
    const { accountId, bookId } = await own();

    expect(await newPicture(accountId, bookId, 99, ONE)).toEqual({ status: "look_again" });
  });

  it("answers an error and logs one code when a start throws", async () => {
    const asked = await own();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(testDb().db, "transaction").mockRejectedValueOnce(Object.assign(new Error("words"), { code: "08006" }));

    expect(await newPicture(asked.accountId, asked.bookId, 1, ONE)).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Starting a new picture failed:", "08006"]]);
  });
});

describe("the free presses", () => {
  it("draws the missing pictures, once", async () => {
    const { accountId, bookId } = await own();
    await losePicture(bookId);

    expect(await drawPictures(accountId, bookId)).toEqual({ status: "started" });
    expect(await drawPictures(accountId, bookId)).toEqual({ status: "busy" });
    expect(await kindsOf(bookId)).toEqual(["book"]);
  });

  it("asks for a new look when no picture or voice is missing", async () => {
    const { accountId, bookId } = await own();

    expect(await drawPictures(accountId, bookId)).toEqual({ status: "look_again" });
  });

  it("makes the voices", async () => {
    const { accountId, bookId } = await own();
    const { pages } = await read(bookId);
    await setPageWords(testDb().db, pages[0]!.id, "The sheep ran home.");

    expect(await readAloud(accountId, bookId)).toEqual({ status: "started" });
    expect(await kindsOf(bookId)).toEqual(["narration"]);
  });

  it("asks for a new look when every page has its voice", async () => {
    const { accountId, bookId } = await own();

    expect(await readAloud(accountId, bookId)).toEqual({ status: "look_again" });
    expect(await kindsOf(bookId)).toEqual([]);
  });

  it("is refused for another account's book", async () => {
    const { bookId } = await own();
    const other = await newAccount();

    expect(await drawPictures(other, bookId)).toEqual({ status: "look_again" });
    expect(await readAloud(other, bookId)).toEqual({ status: "look_again" });
  });
});

/** A story plan that was never started. */
async function newDraft() {
  const accountId = await newAccount();
  const { id: bookId } = await createBook(testDb().db, accountId, sampleBook);
  return { accountId, bookId };
}

/** A whole book whose making ended, with one page still to draw. */
async function ended(state: "cancelled" | "failed", picturesStarted: boolean) {
  const asked = await own();
  await losePicture(asked.bookId);
  await addJob(await read(asked.bookId), {
    kind: "book",
    state,
    failureCode: state === "failed" ? "provider_down" : undefined,
    progress: { picturesStarted },
  });
  await setState(asked.bookId, "failed");
  return asked;
}

async function endedCharacters(state: "cancelled" | "failed", picturesStarted: boolean) {
  const asked = await own();
  await addJob(await read(asked.bookId), {
    kind: "characters",
    state,
    failureCode: state === "failed" ? "provider_down" : undefined,
    progress: {
      picturesStarted,
      parts: [{ kind: "character", number: 1, state: "waiting", code: null }],
      changes: [{ position: 1, name: "Pip", description: "A small white sheep." }],
    },
  });
  return asked;
}

describe("carry on and try again", () => {
  it("carries a stopped book on, free", async () => {
    const { accountId, bookId } = await ended("cancelled", true);

    expect(await carryOn(accountId, bookId, ONE)).toEqual({ status: "price_changed" });
    expect(await carryOn(accountId, bookId, null)).toEqual({ status: "started" });
    expect(await kindsOf(bookId)).toEqual(["book", "book"]);
    expect((await read(bookId)).state).toBe("making");
  });

  it("tries a failed book again at the price of its length", async () => {
    const { accountId, bookId } = await ended("failed", false);
    const code = `cost:book:${(await read(bookId)).pageCount}` as Code;
    await setCredits(code, 3);

    expect(await carryOn(accountId, bookId, null)).toEqual({ status: "price_changed" });
    expect(await carryOn(accountId, bookId, ONE)).toEqual({ status: "price_changed" });
    expect(await kindsOf(bookId)).toEqual(["book"]);
    expect(await carryOn(accountId, bookId, { credits: 3, kind: "picture" })).toEqual({ status: "started" });
    expect(await kindsOf(bookId)).toEqual(["book", "book"]);
  });

  it("carries a stopped characters job on, free", async () => {
    const { accountId, bookId } = await endedCharacters("cancelled", true);

    expect(await carryOn(accountId, bookId, null)).toEqual({ status: "started" });
    expect(await kindsOf(bookId)).toEqual(["characters", "characters"]);
  });

  it("tries a failed characters job again at its price", async () => {
    const { accountId, bookId } = await endedCharacters("failed", false);

    expect(await carryOn(accountId, bookId, null)).toEqual({ status: "price_changed" });
    expect(await carryOn(accountId, bookId, ONE)).toEqual({ status: "started" });
    expect(await kindsOf(bookId)).toEqual(["characters", "characters"]);
  });

  it("has nothing to carry on for a book that did not stop, a draft, or another account", async () => {
    const whole = await own();
    const draft = await newDraft();
    const stopped = await ended("cancelled", true);

    expect(await carryOn(whole.accountId, whole.bookId, null)).toEqual({ status: "look_again" });
    expect(await carryOn(draft.accountId, draft.bookId, ONE)).toEqual({ status: "look_again" });
    expect(await carryOn(await newAccount(), stopped.bookId, null)).toEqual({ status: "look_again" });
    expect(triggerRuns.start).not.toHaveBeenCalled();
  });
});

describe("changing the characters", () => {
  async function withCharacters() {
    const asked = await own();
    const changes = asked.book.characters.map(
      ({ id, name, description }): CharacterChange => ({ characterId: id, name, description }),
    );
    return { ...asked, changes };
  }

  it("starts one job with only the changed ones", async () => {
    const { accountId, bookId, book, changes } = await withCharacters();
    expect(book.characters.length).toBeGreaterThan(1);
    changes[1] = { ...changes[1]!, description: "Wears a red hat." };

    expect(await redrawCharacters(accountId, bookId, changes, ONE)).toEqual({ status: "started" });

    const [job, ...more] = await jobsOf(bookId);
    expect(more).toEqual([]);
    expect(job).toMatchObject({ kind: "characters" });
    expect((job!.progress as Progress).changes).toEqual([
      { position: book.characters[1]!.position, name: changes[1].name, description: "Wears a red hat." },
    ]);
    expect(vi.mocked(checkText).mock.calls).toEqual([[accountId, bookId, `${changes[1].name}\nWears a red hat.`]]);
  });

  it("fills in what was not sent from the book as it is now", async () => {
    const { accountId, bookId, book } = await withCharacters();
    const [first, second] = book.characters;
    const changes = [
      { characterId: first!.id, name: "Pip" },
      { characterId: second!.id, description: "Wears a red hat." },
    ];
    // Another tab's new look, which this one has not read.
    const look = "A tall man in a green coat.";
    await testDb().db.update(characters).set({ description: look }).where(eq(characters.id, first!.id));

    expect(await redrawCharacters(accountId, bookId, changes, ONE)).toEqual({ status: "started" });
    const [job] = await jobsOf(bookId);
    expect((job!.progress as Progress).changes).toEqual([
      { position: first!.position, name: "Pip", description: look },
      { position: second!.position, name: second!.name, description: "Wears a red hat." },
    ]);
    expect(checkText).toHaveBeenCalledWith(accountId, bookId, `Pip\n${look}`);
  });

  it("starts nothing for the same names and looks, or a character that is not in the book", async () => {
    const { accountId, bookId, changes } = await withCharacters();
    const stranger = { characterId: crypto.randomUUID(), name: "Bo", description: "A dog." };

    expect(await redrawCharacters(accountId, bookId, changes, ONE)).toEqual({ status: "look_again" });
    expect(await redrawCharacters(accountId, bookId, [stranger], ONE)).toEqual({ status: "look_again" });
    expect(await kindsOf(bookId)).toEqual([]);
    expect(checkText).not.toHaveBeenCalled();
  });

  it("starts nothing for a refused look", async () => {
    const { accountId, bookId, changes } = await withCharacters();
    changes[0] = { ...changes[0]!, description: "A monster with red eyes." };
    changes[1] = { ...changes[1]!, description: "Wears a red hat." };

    expect(await redrawCharacters(accountId, bookId, changes, ONE)).toMatchObject({ status: "refused" });
    expect(checkText).toHaveBeenCalledTimes(2);
    expect(await kindsOf(bookId)).toEqual([]);
  });

  it("refuses in our own words when the check refuses to answer", async () => {
    const { accountId, bookId, changes } = await withCharacters();
    vi.mocked(checkText).mockRejectedValueOnce(new ProviderError("provider_refused", "the check's own words"));
    changes[0] = { ...changes[0]!, name: "Pip" };

    expect(await redrawCharacters(accountId, bookId, changes, ONE)).toEqual({ status: "refused", reason: NOT_ALLOWED });
    expect(await kindsOf(bookId)).toEqual([]);
  });

  it("starts nothing at another price", async () => {
    const { accountId, bookId, changes } = await withCharacters();
    changes[0] = { ...changes[0]!, name: "Pip" };

    expect(await redrawCharacters(accountId, bookId, changes, null)).toEqual({ status: "price_changed" });
    await setCredits("cost:characters", 3);
    expect(await redrawCharacters(accountId, bookId, changes, ONE)).toEqual({ status: "price_changed" });
    await dropPrice("cost:characters");
    expect(await redrawCharacters(accountId, bookId, changes, ONE)).toEqual({ status: "no_price" });
    expect(await kindsOf(bookId)).toEqual([]);
  });

  it("checks nothing while a job is open, or for another account", async () => {
    const { accountId, bookId, changes } = await withCharacters();
    changes[0] = { ...changes[0]!, name: "Pip" };

    expect(await redrawCharacters(await newAccount(), bookId, changes, ONE)).toEqual({ status: "look_again" });
    await openJob(bookId, "narration");
    expect(await redrawCharacters(accountId, bookId, changes, ONE)).toEqual({ status: "busy" });
    expect(checkText).not.toHaveBeenCalled();
  });
});

describe("stopping", () => {
  it("stops a book before its pictures", async () => {
    const asked = await newDraft();
    await startBook(asked);

    expect(await stopBook(asked.accountId, asked.bookId, true)).toEqual({ status: "stopped" });
    expect((await jobsOf(asked.bookId)).map((job) => job.state)).toEqual(["cancelled"]);
    expect((await read(asked.bookId)).state).toBe("failed");
  });

  it("stops a book after its pictures started", async () => {
    const { accountId, bookId } = await own();
    await addJob(await read(bookId), { kind: "book", state: "running", progress: { picturesStarted: true } });
    await setState(bookId, "making");

    // The question was asked before the pictures started, and promised the credits.
    expect(await stopBook(accountId, bookId, true)).toEqual({ status: "look_again" });
    expect((await jobsOf(bookId)).map((job) => job.state)).toEqual(["running"]);
    expect(await stopBook(accountId, bookId, false)).toEqual({ status: "stopped" });
    expect((await jobsOf(bookId)).map((job) => job.state)).toEqual(["cancelled"]);
  });

  it("asks for a new look when nothing is open, or the book is another account's", async () => {
    const { accountId, bookId } = await own();

    expect(await stopBook(accountId, bookId, false)).toEqual({ status: "look_again" });
    await openJob(bookId, "characters");
    expect(await stopBook(await newAccount(), bookId, false)).toEqual({ status: "look_again" });
    expect((await jobsOf(bookId)).map((job) => job.state)).toEqual(["running"]);
  });

  it("answers an error and logs one code", async () => {
    const { accountId, bookId } = await own();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(testDb().db, "select").mockImplementationOnce(() => {
      throw Object.assign(new Error("words"), { code: "08006" });
    });

    expect(await stopBook(accountId, bookId, false)).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Stopping a book failed:", "08006"]]);
  });
});

describe("deleting", () => {
  it.each(["failed", "in_review", "approved"] as const)("removes the owner's %s book and its files", async (state) => {
    const { accountId, bookId, book } = await own(state === "approved" ? "approved" : "in_review");
    if (state === "failed") await setState(bookId, "failed");
    expect(book.pages[0]!.picture).not.toBeNull();
    const removed = vi.fn(async () => {});
    files.remove = removed;

    expect(await removeBook(accountId, bookId)).toEqual({ status: "deleted" });
    expect(await getBook(testDb().db, bookId)).toBeNull();
    expect(removed).toHaveBeenCalledWith(book.pages[0]!.picture!.key);
  });

  it("keeps another account's book", async () => {
    const { bookId } = await own();

    expect(await removeBook(await newAccount(), bookId)).toEqual({ status: "gone" });
    expect(await getBook(testDb().db, bookId)).not.toBeNull();
  });

  it("leaves a draft to the Create screen", async () => {
    const { accountId, bookId } = await newDraft();

    expect(await removeBook(accountId, bookId)).toEqual({ status: "gone" });
    expect(await getBook(testDb().db, bookId)).not.toBeNull();
  });

  it.each(["page_picture", "page_words", "narration", "cover", "characters", "book"] as const)(
    "refuses while a %s job is open",
    async (kind) => {
      const { accountId, bookId } = await own();
      await openJob(bookId, kind);

      expect(await removeBook(accountId, bookId)).toEqual({ status: "busy" });
      expect(await getBook(testDb().db, bookId)).not.toBeNull();
    },
  );

  it("is still deleted when files could not be removed, and logs only how many", async () => {
    const { accountId, bookId } = await own();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    files.remove = async () => Promise.reject(Object.assign(new Error("a key"), { code: "E_STORE" }));

    expect(await removeBook(accountId, bookId)).toEqual({ status: "deleted" });
    expect(await getBook(testDb().db, bookId)).toBeNull();
    const line = ["Files of a deleted book could not be removed:", expect.any(Number), "E_STORE"];
    expect(logged.mock.calls).toEqual([line]);
  });

  it("answers an error and logs one code", async () => {
    const { accountId, bookId } = await own();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(testDb().db, "transaction").mockRejectedValueOnce(Object.assign(new Error("words"), { code: "08006" }));

    expect(await removeBook(accountId, bookId)).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Deleting a book failed:", "08006"]]);
  });
});
