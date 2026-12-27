import { eq } from "drizzle-orm";
import { jobs } from "@swistory/shared/db/schema";
import { lookUpPassage } from "@swistory/story-engine/bible";
import { honestyDraft } from "@swistory/story-engine/sample";
import { ProviderError } from "@swistory/story-engine/providers";
import { createBook, getBook, setCoverArtState } from "@swistory/story-engine/store";
import { addJob, newAccount, setState, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { bookFiles } from "./book-files";
import { passageOf, saveQuestions, saveTapLabel, saveTitle, saveWords } from "./book-edits";
import { drawTitle } from "./cover-title";
import { startNarration } from "./making";
import { checkText } from "./plan";

const triggerRuns = { start: vi.fn(), cancel: vi.fn(), look: vi.fn() };
let isConfigured = true;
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

vi.mock("./making", async (original) => {
  const real = await original<typeof import("./making")>();
  return { ...real, startNarration: vi.fn(real.startNarration) };
});
vi.mock("@swistory/story-engine/bible", async (original) => {
  const real = await original<typeof import("@swistory/story-engine/bible")>();
  return { ...real, lookUpPassage: vi.fn(real.lookUpPassage) };
});

openTestDb();

const REFUSED = "That one may be frightening for a child. Let us try a gentler idea.";
const NOT_ALLOWED = "These words are not ones we can put in a children's book. Change them and try again.";

let runs = 0;
beforeEach(() => {
  vi.clearAllMocks();
  isConfigured = true;
  triggerRuns.start.mockImplementation(async () => `run_edit_${++runs}`);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const read = async (bookId: string) => (await getBook(testDb().db, bookId))!;
const page = async (bookId: string, number = 1) => (await read(bookId)).pages[number - 1]!;
const jobsOf = (bookId: string) => testDb().db.select().from(jobs).where(eq(jobs.bookId, bookId));

async function own(state: "in_review" | "approved" = "in_review") {
  const accountId = await newAccount();
  const book = await wholeBook(accountId, state);
  return { accountId, book, pageId: book.pages[0]!.id };
}

/** An open job that holds one page. */
async function holdPage(bookId: string, kind: "page_picture" | "page_words" | "narration", number: number) {
  const book = await read(bookId);
  const part = kind === "page_picture" ? "page" : kind === "page_words" ? "words" : "voice";
  await addJob(book, {
    kind,
    state: "running",
    pageId: book.pages[number - 1]!.id,
    progress: { parts: [{ kind: part, number, state: "making", code: null }] },
  });
}

const holdCover = async (bookId: string) =>
  addJob(await read(bookId), {
    kind: "cover",
    state: "running",
    progress: { parts: [{ kind: "cover", number: null, state: "making", code: null }] },
  });

const holdCharacters = async (bookId: string) =>
  addJob(await read(bookId), {
    kind: "characters",
    state: "running",
    progress: { parts: [{ kind: "character", number: 1, state: "making", code: null }] },
  });

/** Runs `during` while the next safety check is out. */
async function whileChecking(during: () => Promise<unknown>) {
  const real = await vi.importActual<typeof import("./plan")>("./plan");
  vi.mocked(checkText).mockImplementationOnce(async (...asked) => {
    await during();
    return real.checkText(...asked);
  });
}

describe("saveWords", () => {
  it("saves checked words, takes the approval away, and asks for that page's voice", async () => {
    const { accountId, book, pageId } = await own("approved");

    expect(await saveWords(accountId, book.id, pageId, "The sheep ran home.")).toEqual({ status: "saved" });

    expect(checkText).toHaveBeenCalledWith(accountId, book.id, "The sheep ran home.");
    const now = await read(book.id);
    expect(now.state).toBe("in_review");
    expect(now.pages[0]).toMatchObject({ text: "The sheep ran home.", approved: false });
    expect(now.pages[1]!.approved).toBe(true);
    expect(await jobsOf(book.id)).toEqual([expect.objectContaining({ kind: "narration", pageId })]);
  });

  it("keeps the old words when the safety check refuses", async () => {
    const { accountId, book, pageId } = await own("approved");

    const answer = await saveWords(accountId, book.id, pageId, "A monster came.");

    expect(answer).toEqual({ status: "refused", reason: REFUSED });
    expect(await page(book.id)).toMatchObject({ text: book.pages[0]!.text, approved: true });
    expect(await jobsOf(book.id)).toEqual([]);
  });

  it("has words of its own for a refusal that gives no reason", async () => {
    const { accountId, book, pageId } = await own();
    const refused = { status: "refused", reason: NOT_ALLOWED };

    vi.mocked(checkText).mockResolvedValueOnce({ allowed: false, reason: null });
    expect(await saveWords(accountId, book.id, pageId, "New words.")).toEqual(refused);
    vi.mocked(checkText).mockRejectedValueOnce(new ProviderError("provider_refused", "a provider's words"));
    expect(await saveWords(accountId, book.id, pageId, "New words.")).toEqual(refused);
  });

  it("answers an error, with a code and nothing more in the log, when the check fails", async () => {
    const { accountId, book, pageId } = await own();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(checkText).mockRejectedValueOnce(new ProviderError("provider_timeout", "a provider's words"));

    expect(await saveWords(accountId, book.id, pageId, "New words.")).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Saving a change by hand failed:", "provider_timeout"]]);
  });

  it("is saved all the same when starts are not switched on", async () => {
    isConfigured = false;
    const { accountId, book, pageId } = await own();

    expect(await saveWords(accountId, book.id, pageId, "New words.")).toEqual({ status: "saved" });
    expect((await page(book.id)).text).toBe("New words.");
    expect(await jobsOf(book.id)).toEqual([]);
  });

  it.each(["page_picture", "page_words", "narration"] as const)(
    "is busy while a %s job holds the page, and checks nothing",
    async (kind) => {
      const { accountId, book, pageId } = await own();
      await holdPage(book.id, kind, 1);

      expect(await saveWords(accountId, book.id, pageId, "A monster.")).toEqual({ status: "busy" });
      expect(checkText).not.toHaveBeenCalled();
      expect((await page(book.id)).text).toBe(book.pages[0]!.text);
    },
  );

  it.each(["page_picture", "page_words", "narration"] as const)(
    "saves while a %s job holds another page",
    async (kind) => {
      const { accountId, book, pageId } = await own();
      await holdPage(book.id, kind, 2);

      expect(await saveWords(accountId, book.id, pageId, "New words.")).toEqual({ status: "saved" });
      expect((await page(book.id)).text).toBe("New words.");
    },
  );

  it("is busy when a job starts while the words are checked", async () => {
    const { accountId, book, pageId } = await own();
    await whileChecking(() => holdPage(book.id, "page_picture", 1));

    expect(await saveWords(accountId, book.id, pageId, "New words.")).toEqual({ status: "busy" });
    expect((await page(book.id)).text).toBe(book.pages[0]!.text);
  });

  it("checks nothing for words the age does not allow, or for no words", async () => {
    const { accountId, book, pageId } = await own();
    const long = Array.from({ length: 26 }, () => "sheep").join(" ");

    expect(await saveWords(accountId, book.id, pageId, long)).toEqual({ status: "error" });
    expect(await saveWords(accountId, book.id, pageId, "  ")).toEqual({ status: "error" });
    expect(checkText).not.toHaveBeenCalled();
    expect((await page(book.id)).text).toBe(book.pages[0]!.text);
  });

  it("asks for another look when the book starts being made while the words are checked", async () => {
    const { accountId, book, pageId } = await own();
    await whileChecking(() => setState(book.id, "making"));

    expect(await saveWords(accountId, book.id, pageId, "New words.")).toEqual({ status: "look_again" });
  });

  it("is saved all the same, with a code and nothing more in the log, when the voice throws", async () => {
    const { accountId, book, pageId } = await own();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(startNarration).mockRejectedValueOnce(Object.assign(new Error("its words"), { code: "ECONNRESET" }));

    expect(await saveWords(accountId, book.id, pageId, "New words.")).toEqual({ status: "saved" });
    expect((await page(book.id)).text).toBe("New words.");
    expect(logged.mock.calls).toEqual([["Starting a page's voice failed:", "ECONNRESET"]]);
  });

  it("answers gone for another account, and checks nothing", async () => {
    const { book, pageId } = await own();

    expect(await saveWords(await newAccount(), book.id, pageId, "New words.")).toEqual({ status: "gone" });
    expect(checkText).not.toHaveBeenCalled();
  });

  it("asks for another look at a book being made, and at a page that is not there", async () => {
    const { accountId, book, pageId } = await own();
    const { book: other } = await own();

    expect(await saveWords(accountId, book.id, other.pages[0]!.id, "New words.")).toEqual({ status: "look_again" });
    await setState(book.id, "making");
    expect(await saveWords(accountId, book.id, pageId, "A monster.")).toEqual({ status: "look_again" });
    expect(checkText).not.toHaveBeenCalled();
    expect((await page(other.id)).text).toBe(other.pages[0]!.text);
  });
});

describe("saveTapLabel", () => {
  it("changes the label alone, trimmed, and unapproves the page", async () => {
    const { accountId, book, pageId } = await own("approved");
    const before = book.pages[0]!.tapTarget;

    expect(await saveTapLabel(accountId, book.id, pageId, "  the lost sheep  ")).toEqual({ status: "saved" });

    expect(await page(book.id)).toMatchObject({ tapTarget: { ...before, label: "the lost sheep" }, approved: false });
    expect(checkText).toHaveBeenCalledWith(accountId, book.id, "the lost sheep");
    expect(await jobsOf(book.id)).toEqual([]);
  });

  it("refuses five words, and what the safety check refuses", async () => {
    const { accountId, book, pageId } = await own();

    expect(await saveTapLabel(accountId, book.id, pageId, "the very big lost sheep")).toEqual({ status: "error" });
    expect(await saveTapLabel(accountId, book.id, pageId, "the monster")).toEqual({ status: "refused", reason: REFUSED });
    expect((await page(book.id)).tapTarget).toEqual(book.pages[0]!.tapTarget);
  });

  it("is busy while a job holds the page", async () => {
    const { accountId, book, pageId } = await own();
    await holdPage(book.id, "page_picture", 1);

    expect(await saveTapLabel(accountId, book.id, pageId, "the sheep")).toEqual({ status: "busy" });
    expect(checkText).not.toHaveBeenCalled();
    expect((await page(book.id)).tapTarget).toEqual(book.pages[0]!.tapTarget);
  });
});

describe("saveQuestions", () => {
  it("saves one to five, trimmed and each checked, and an approved book stays approved", async () => {
    const { accountId, book } = await own("approved");

    expect(await saveQuestions(accountId, book.id, [" Who was lost? "])).toEqual({ status: "saved" });
    expect((await read(book.id)).questions).toEqual(["Who was lost?"]);
    const five = ["One?", "Two?", "Three?", "Four?", "Five?"];
    expect(await saveQuestions(accountId, book.id, five)).toEqual({ status: "saved" });

    expect(await read(book.id)).toMatchObject({ questions: five, state: "approved" });
    expect(vi.mocked(checkText).mock.calls.map(([, , text]) => text)).toEqual(["Who was lost?", ...five]);
  });

  it("refuses none, six, and an empty one", async () => {
    const { accountId, book } = await own();

    for (const asked of [[], ["1", "2", "3", "4", "5", "6"], ["Who?", " "]]) {
      expect(await saveQuestions(accountId, book.id, asked)).toEqual({ status: "error" });
    }
    expect((await read(book.id)).questions).toEqual(book.questions);
  });

  it("answers with the first refusal and keeps them all as they were", async () => {
    const { accountId, book } = await own();
    vi.mocked(checkText)
      .mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({ allowed: false, reason: "The first." })
      .mockResolvedValueOnce({ allowed: false, reason: "The second." });

    const answer = await saveQuestions(accountId, book.id, ["One?", "Two?", "Three?"]);

    expect(answer).toEqual({ status: "refused", reason: "The first." });
    expect((await read(book.id)).questions).toEqual(book.questions);
  });

  it("is busy while the characters are redrawn, and not while a page is", async () => {
    const { accountId, book } = await own();
    await holdPage(book.id, "page_words", 1);
    expect(await saveQuestions(accountId, book.id, ["Who?"])).toEqual({ status: "saved" });

    await holdCharacters(book.id);
    vi.mocked(checkText).mockClear();
    expect(await saveQuestions(accountId, book.id, ["Why?"])).toEqual({ status: "busy" });
    expect(checkText).not.toHaveBeenCalled();
    expect((await read(book.id)).questions).toEqual(["Who?"]);
  });
});

describe("saveTitle", () => {
  it("saves the title and draws it, and the cover needs approval again", async () => {
    const { accountId, book } = await own();
    await drawTitle(accountId, book.id);
    const before = (await read(book.id)).cover.titled!;

    expect(await saveTitle(accountId, book.id, "  The Lost Lamb  ")).toEqual({ status: "saved" });

    const now = await read(book.id);
    expect(now.title).toBe("The Lost Lamb");
    expect(now.cover.approved).toBe(false);
    expect(now.cover.titled!.key).not.toBe(before.key);
    expect(await bookFiles().get(before.key)).toBeNull();
    expect(await bookFiles().get(now.cover.titled!.key)).not.toBeNull();
  });

  it("takes an approved book back to review", async () => {
    const { accountId, book } = await own("approved");

    expect(await saveTitle(accountId, book.id, "The Lost Lamb")).toEqual({ status: "saved" });
    expect(await read(book.id)).toMatchObject({ state: "in_review", cover: { approved: false } });
  });

  it("is saved all the same when the title cannot be drawn", async () => {
    const { accountId, book } = await own();
    await setCoverArtState(testDb().db, book.id, "failed");

    expect(await saveTitle(accountId, book.id, "The Lost Lamb")).toEqual({ status: "saved" });
    expect(await read(book.id)).toMatchObject({ title: "The Lost Lamb", cover: { titled: null } });
  });

  it("keeps the old title and its picture when the safety check refuses", async () => {
    const { accountId, book } = await own("approved");

    expect(await saveTitle(accountId, book.id, "The Monster")).toEqual({ status: "refused", reason: REFUSED });
    expect(await read(book.id)).toMatchObject({
      title: book.title,
      state: "approved",
      cover: { titled: book.cover.titled },
    });
  });

  it("is busy while the characters are redrawn", async () => {
    const { accountId, book } = await own();
    await holdCharacters(book.id);

    expect(await saveTitle(accountId, book.id, "The Lost Lamb")).toEqual({ status: "busy" });
    expect(checkText).not.toHaveBeenCalled();
    expect((await read(book.id)).title).toBe(book.title);
  });

  it("is busy while the cover is being made, and takes no title too long", async () => {
    const { accountId, book } = await own();

    expect(await saveTitle(accountId, book.id, "a".repeat(121))).toEqual({ status: "error" });
    await holdCover(book.id);
    expect(await saveTitle(accountId, book.id, "The Lost Lamb")).toEqual({ status: "busy" });
    expect(checkText).not.toHaveBeenCalled();
    expect((await read(book.id)).title).toBe(book.title);
  });
});

describe("passageOf", () => {
  it("gives the lookup's words of the book's passage, in the book's Bible", async () => {
    const { accountId, book } = await own();
    const passage = await lookUpPassage(book.scriptureRef!, book.translation);
    if (!passage.found) throw new Error("not found");

    expect(await passageOf(accountId, book.id)).toEqual({
      status: "found",
      reference: passage.reference,
      bible: book.translation === "web" ? "World English Bible" : "King James Version",
      text: passage.text,
      absent: passage.absent,
    });
  });

  it("has none when the lookup finds nothing", async () => {
    const { accountId, book } = await own();
    vi.mocked(lookUpPassage).mockResolvedValueOnce({ found: false, reason: "no_such_verse", otherVersion: null });

    expect(await passageOf(accountId, book.id)).toEqual({ status: "not_found" });
  });

  it("answers an error, with a code and nothing more in the log, when the lookup throws", async () => {
    const { accountId, book } = await own();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(lookUpPassage).mockRejectedValueOnce(new Error("its words"));

    expect(await passageOf(accountId, book.id)).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Reading a passage failed:", "unknown"]]);
  });

  it("has none for a character-building story, or for another account", async () => {
    const { book } = await own();
    const accountId = await newAccount();
    const { title, kind, scriptureRef, value } = honestyDraft;
    const character = await createBook(testDb().db, accountId, {
      kind,
      scriptureRef,
      value,
      idea: title,
      storyPlan: title,
      ageBand: "3-5",
      pageCount: 6,
      styleId: book.styleId,
      translation: "web",
    });

    expect(await passageOf(accountId, character.id)).toEqual({ status: "not_found" });
    expect(await passageOf(accountId, book.id)).toEqual({ status: "not_found" });
  });
});
