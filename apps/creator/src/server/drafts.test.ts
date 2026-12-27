import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { accounts, books, prices, providerCalls } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import type { BookState } from "@swistory/shared/db/values";
import { ProviderError } from "@swistory/story-engine/providers";
import { getBookFiles, makeSampleBook } from "@swistory/story-engine/sample";
import { approveAll, BookStoreError, deleteBook, getBook, listBooks, setChoices } from "@swistory/story-engine/store";
import type { DraftChoices } from "@/lib/create-state";
import { openTestDb, testDb } from "@/testing/db";
import { openDraft, removeDraft, saveChoices, startDraft } from "./drafts";
import { startBook } from "./making";
import { checkText, provePassage } from "./plan";

const triggerRuns = { start: vi.fn(), cancel: vi.fn(), look: vi.fn() };
let isConfigured = true;
let env: Record<string, string> = {};
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("@swistory/shared/env", async (original) => ({
  ...(await original<typeof import("@swistory/shared/env")>()),
  providerEnv: () => env,
  triggerConfigured: () => isConfigured,
}));
vi.mock("@/trigger/runs", async (original) => ({
  ...(await original<typeof import("@/trigger/runs")>()),
  get triggerRuns() {
    return triggerRuns;
  },
}));
// The real ones, watched, so that a test can stand between two steps of a start.
vi.mock("./making", async (original) => {
  const real = await original<typeof import("./making")>();
  return { ...real, startBook: vi.fn(real.startBook) };
});
vi.mock("@swistory/story-engine/store", async (original) => {
  const real = await original<typeof import("@swistory/story-engine/store")>();
  return { ...real, setChoices: vi.fn(real.setChoices) };
});
vi.mock("./plan", async (original) => {
  const real = await original<typeof import("./plan")>();
  return { ...real, checkText: vi.fn(real.checkText), provePassage: vi.fn(real.provePassage) };
});

openTestDb();

const bible: DraftChoices = {
  kind: "bible",
  idea: "the lost sheep",
  storyPlan: "A shepherd looks for one lost sheep.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  ageBand: "3-5",
  pageCount: 6,
  styleId: "paper-cutout",
};
const honesty: DraftChoices = { ...bible, kind: "character", scriptureRef: null, value: "honesty" };

type Writer = Parameters<typeof saveChoices>[0];
const newAccount = async (settings: Record<string, unknown> = {}): Promise<Writer> => {
  const id = await addAuthUser(testDb().client);
  await testDb().db.insert(accounts).values({ id, email: "parent@example.com", settings });
  return { id, settings };
};
const newDraft = async (account: Writer, choices = bible) => {
  const saved = await saveChoices(account, null, choices);
  if (saved.status !== "saved") throw new Error(saved.status);
  return saved.bookId;
};
const stored = async (bookId: string) => (await getBook(testDb().db, bookId))!;
const ownBooks = async (account: Writer) => listBooks(testDb().db, account.id);
/** A whole book of the account's, in a state that is no longer a draft's. */
const bookIn = async (account: Writer, state: BookState) => {
  const files = getBookFiles({ urlForSample: (key) => key });
  const { id } = await makeSampleBook(testDb().db, files, account.id);
  // An approved book has every part approved, which only the store's own approval does.
  if (state === "approved") await approveAll(testDb().db, id, (await getBook(testDb().db, id))!);
  else await testDb().db.update(books).set({ state }).where(eq(books.id, id));
  return id;
};
const PAST_DRAFT: BookState[] = ["making", "failed", "in_review", "approved"];
const silence = () => vi.spyOn(console, "error").mockImplementation(() => {});
const breakTheDatabase = () =>
  vi.spyOn(testDb().db.query.books, "findFirst").mockImplementation(() => {
    throw Object.assign(new Error("Hannah and the sheep"), { code: "ECONNREFUSED" });
  });

beforeEach(async () => {
  vi.clearAllMocks();
  env = {};
  isConfigured = true;
  triggerRuns.start.mockImplementation(async () => `run_${randomUUID()}`);
  await testDb().db.delete(providerCalls);
  await testDb().db.delete(prices);
  await seedPlaceholderPrices(testDb().db);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("saveChoices", () => {
  it("makes one draft, then changes that one", async () => {
    const account = await newAccount();

    const bookId = await newDraft(account);
    const again = await saveChoices(account, bookId, { ...bible, storyPlan: "New words.", pageCount: 10 });

    expect(again).toMatchObject({ status: "saved", bookId });
    expect(await ownBooks(account)).toHaveLength(1);
    expect(await stored(bookId)).toMatchObject({ state: "draft", storyPlan: "New words.", pageCount: 10 });
  });

  it("takes the translation from the account's setting at each save", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    expect((await stored(bookId)).translation).toBe("web");

    await saveChoices({ ...account, settings: { translation: "kjv" } }, bookId, bible);

    expect((await stored(bookId)).translation).toBe("kjv");
  });

  it("stores the lookup's tidy reference", async () => {
    const account = await newAccount();

    const saved = await saveChoices(account, null, { ...bible, scriptureRef: "luke 15: 3 - 7" });

    expect(saved).toMatchObject({ status: "saved", choices: { scriptureRef: "Luke 15:3-7" } });
    expect((await stored((saved as { bookId: string }).bookId)).scriptureRef).toBe("Luke 15:3-7");
  });

  it("saves a character-building story, with no passage", async () => {
    const bookId = await newDraft(await newAccount(), honesty);

    expect(await stored(bookId)).toMatchObject({ kind: "character", scriptureRef: null, value: "honesty" });
    expect(provePassage).not.toHaveBeenCalled();
  });

  it.each<[string, DraftChoices, "no_passage" | "error"]>([
    ["a passage the lookup does not find", { ...bible, scriptureRef: "Luke 99:1" }, "no_passage"],
    ["a blank plan", { ...bible, storyPlan: "  \n " }, "error"],
    ["a plan too long", { ...bible, storyPlan: "a".repeat(1501) }, "error"],
    ["a passage on a character-building story", { ...honesty, scriptureRef: "Luke 15:3-7" }, "error"],
    ["a Bible story with no passage", { ...bible, scriptureRef: null }, "error"],
  ])("refuses %s, and changes nothing", async (_, choices, status) => {
    const account = await newAccount();
    const bookId = await newDraft(account);

    expect(await saveChoices(account, bookId, choices)).toEqual({ status });
    expect(await saveChoices(account, null, choices)).toEqual({ status });

    expect(await ownBooks(account)).toHaveLength(1);
    expect(await stored(bookId)).toMatchObject({ storyPlan: bible.storyPlan, scriptureRef: "Luke 15:3-7" });
  });

  it("takes a plan of 1,500 characters", async () => {
    const saved = await saveChoices(await newAccount(), null, { ...bible, storyPlan: "a".repeat(1500) });

    expect(saved.status).toBe("saved");
  });

  it("does not find another account's draft, or a book that is not there", async () => {
    const bookId = await newDraft(await newAccount());
    const other = await newAccount();

    expect(await saveChoices(other, bookId, { ...bible, storyPlan: "Mine now." })).toEqual({ status: "gone" });
    expect(await saveChoices(other, randomUUID(), bible)).toEqual({ status: "gone" });
    expect((await stored(bookId)).storyPlan).toBe(bible.storyPlan);
    expect(await ownBooks(other)).toEqual([]);
  });

  it.each(PAST_DRAFT)("leaves a book in %s as it is", async (state) => {
    const account = await newAccount();
    const bookId = await bookIn(account, state);

    expect(await saveChoices(account, bookId, { ...bible, storyPlan: "Too late." })).toEqual({
      status: "started",
      bookId,
    });
    const [row] = await testDb().db.select().from(books).where(eq(books.id, bookId));
    expect(row!.storyPlan).not.toBe("Too late.");
  });

  // The book can change between the read and the write, and then the store refuses.
  it.each([
    ["not_allowed", "started"],
    ["not_found", "gone"],
  ] as const)("answers the store's %s as %s", async (code, status) => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    vi.mocked(setChoices).mockRejectedValueOnce(new BookStoreError(code, "No"));

    expect(await saveChoices(account, bookId, bible)).toEqual(status === "started" ? { status, bookId } : { status });
  });

  it("answers a failure with an error, and logs its code only", async () => {
    const log = silence();
    const account = await newAccount();
    breakTheDatabase();

    expect(await saveChoices(account, randomUUID(), bible)).toEqual({ status: "error" });
    expect(log.mock.calls).toEqual([["Saving a draft failed:", "ECONNREFUSED"]]);
  });
});

describe("openDraft", () => {
  it.each([bible, honesty])("gives back every choice saved: $kind", async (choices) => {
    const account = await newAccount();
    const id = await newDraft(account, choices);

    expect(await openDraft(account, id)).toEqual({ draft: { id, choices, otherVersion: null } });
  });

  it("names a version in the idea that is not offered, and the account's own Bible", async () => {
    const account = await newAccount({ translation: "kjv" });
    const id = await newDraft(account, { ...bible, idea: "the lost sheep, NIV" });

    expect(await openDraft(account, id)).toMatchObject({
      draft: { otherVersion: { name: "NIV", bible: "King James Version" } },
    });
  });

  it.each(PAST_DRAFT)("sends a book in %s to its own page", async (state) => {
    const account = await newAccount();
    const id = await bookIn(account, state);

    expect(await openDraft(account, id)).toEqual({ goTo: `/books/${id}` });
  });

  it("sends what is not the account's book to a new story", async () => {
    const theirs = await newDraft(await newAccount());
    const account = await newAccount();

    for (const id of [theirs, "not-an-id", randomUUID()]) {
      expect(await openDraft(account, id)).toEqual({ goTo: "/create" });
    }
  });
});

describe("startDraft", () => {
  const NOT_ALLOWED = "This plan is not one we can make into a children's book. Change it and try again.";
  const jobStarted = () => expect(triggerRuns.start).toHaveBeenCalled();
  const nothingStarted = () => {
    expect(startBook).not.toHaveBeenCalled();
    expect(triggerRuns.start).not.toHaveBeenCalled();
  };

  it("saves what the screen holds, checks the plan, and starts the book", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);

    const answer = await startDraft(account, bookId, { ...bible, storyPlan: "The last words typed." });

    expect(answer).toEqual({ goTo: `/books/${bookId}` });
    expect(vi.mocked(startBook).mock.calls).toEqual([[{ accountId: account.id, bookId }]]);
    jobStarted();
    expect(await stored(bookId)).toMatchObject({ state: "making", storyPlan: "The last words typed." });
    expect(await testDb().db.select().from(providerCalls)).toMatchObject([
      { capability: "screen", accountId: account.id, bookId, request: { input: { text: "The last words typed." } } },
    ]);
  });

  it("does not start a plan the safety check refused, and keeps the draft", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);

    const answer = await startDraft(account, bookId, { ...bible, storyPlan: "A monster in the field." });

    expect(answer).toEqual({ status: "declined", reason: expect.any(String) });
    nothingStarted();
    expect(await stored(bookId)).toMatchObject({ state: "draft", storyPlan: "A monster in the field." });
  });

  it.each<[string, () => void]>([
    ["gives no reason", () => vi.mocked(checkText).mockResolvedValueOnce({ allowed: false, reason: null })],
    [
      "throws a refusal",
      () => vi.mocked(checkText).mockRejectedValueOnce(new ProviderError("provider_refused", "No")),
    ],
  ])("declines in our own words when the check %s", async (_, check) => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    check();

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "declined", reason: NOT_ALLOWED });
    nothingStarted();
  });

  it("does not start a plan the safety check did not see", async () => {
    const log = silence();
    const account = await newAccount();
    const bookId = await newDraft(account);
    env = { PROVIDER_SCREEN: "mock:fail" };

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "error" });
    nothingStarted();
    expect(log.mock.calls).toEqual([["Starting a book failed:", "provider_unavailable"]]);
  });

  /** Runs `meanwhile` while the safety check is out, as another tab would. */
  const duringTheCheck = (meanwhile: () => Promise<unknown>) =>
    vi.mocked(checkText).mockImplementationOnce(async () => {
      await meanwhile();
      return { allowed: true };
    });

  it.each<[string, DraftChoices, Partial<DraftChoices>]>([
    ["plan", bible, { storyPlan: "Words nobody checked." }],
    ["passage", bible, { scriptureRef: "Matthew 21:1-11" }],
    ["kind", honesty, { kind: "bible", scriptureRef: "Luke 15:3-7", value: null }],
    ["value", honesty, { value: "kindness" }],
    ["age", bible, { ageBand: "9-12" }],
    ["length", bible, { pageCount: 14 }],
    ["style", bible, { styleId: "clay-3d" }],
  ])("does not start when the draft's %s changed during the check", async (_, choices, elsewhere) => {
    const account = await newAccount();
    const bookId = await newDraft(account, choices);
    duringTheCheck(() => setChoices(testDb().db, bookId, { ...choices, translation: "web", ...elsewhere }));

    expect(await startDraft(account, bookId, choices)).toEqual({ status: "changed" });
    nothingStarted();
  });

  it("starts when only the idea changed during the check", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    duringTheCheck(() => setChoices(testDb().db, bookId, { ...bible, translation: "web", idea: "another idea" }));

    expect(await startDraft(account, bookId, bible)).toEqual({ goTo: `/books/${bookId}` });
  });

  it("does not start a draft deleted during the check", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    duringTheCheck(() => deleteBook(testDb().db, getBookFiles({ urlForSample: (key) => key }), bookId));

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "gone" });
    nothingStarted();
  });

  it("does not start a second time a book started during the check", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    duringTheCheck(() => testDb().db.update(books).set({ state: "making" }).where(eq(books.id, bookId)));

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "started", bookId });
    nothingStarted();
  });

  it("does not start a passage the lookup refuses", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);

    expect(await startDraft(account, bookId, { ...bible, scriptureRef: "Luke 99:1" })).toEqual({
      status: "no_passage",
    });
    nothingStarted();
  });

  it("proves the passage again before the start", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    vi.mocked(provePassage)
      .mockResolvedValueOnce({ found: true, reference: "Luke 15:3-7", text: "" })
      .mockResolvedValueOnce({ found: false, tooLong: false });

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "no_passage" });
    nothingStarted();
  });

  it("does not start without a price, and checks nothing", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    await testDb().db.delete(prices).where(eq(prices.code, "cost:book:6"));

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "no_price" });
    expect(checkText).not.toHaveBeenCalled();
    nothingStarted();
  });

  it("says when making books is not switched on", async () => {
    isConfigured = false;
    const account = await newAccount();
    const bookId = await newDraft(account);

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "not_switched_on" });
    expect((await stored(bookId)).state).toBe("draft");
  });

  it.each([
    ["busy", { status: "started" }],
    ["wrong_state", { status: "started" }],
    ["nothing_to_do", { status: "started" }],
    ["not_found", { status: "gone" }],
    ["not_enough_credits", { status: "not_enough_credits" }],
  ] as const)("answers a start refused as %s", async (reason, answer) => {
    const account = await newAccount();
    const bookId = await newDraft(account);
    vi.mocked(startBook).mockResolvedValueOnce({ ok: false, reason });

    expect(await startDraft(account, bookId, bible)).toEqual(
      answer.status === "started" ? { ...answer, bookId } : answer,
    );
  });

  it("starts no second time a book already started", async () => {
    const account = await newAccount();
    const bookId = await bookIn(account, "making");

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "started", bookId });
    nothingStarted();
  });

  it("does not start another account's book", async () => {
    const bookId = await newDraft(await newAccount());

    expect(await startDraft(await newAccount(), bookId, bible)).toEqual({ status: "gone" });
    nothingStarted();
  });

  it("answers a failure with an error", async () => {
    const log = silence();
    const account = await newAccount();
    const bookId = await newDraft(account);
    vi.mocked(startBook).mockRejectedValueOnce(Object.assign(new Error("Hannah"), { code: "ECONNREFUSED" }));

    expect(await startDraft(account, bookId, bible)).toEqual({ status: "error" });
    expect(log.mock.calls).toEqual([["Starting a book failed:", "ECONNREFUSED"]]);
  });
});

describe("removeDraft", () => {
  it("removes the owner's draft", async () => {
    const account = await newAccount();
    const bookId = await newDraft(account);

    expect(await removeDraft(account, bookId)).toEqual({ status: "deleted" });
    expect(await ownBooks(account)).toEqual([]);
  });

  it("does not find another account's draft", async () => {
    const owner = await newAccount();
    const bookId = await newDraft(owner);

    expect(await removeDraft(await newAccount(), bookId)).toEqual({ status: "gone" });
    expect(await ownBooks(owner)).toHaveLength(1);
  });

  it.each(PAST_DRAFT)("keeps a book in %s", async (state) => {
    const account = await newAccount();
    const bookId = await bookIn(account, state);

    expect(await removeDraft(account, bookId)).toEqual({ status: "started" });
    expect(await ownBooks(account)).toHaveLength(1);
  });

  it("answers a failure with an error, and logs its code only", async () => {
    const log = silence();
    const account = await newAccount();
    breakTheDatabase();

    expect(await removeDraft(account, randomUUID())).toEqual({ status: "error" });
    expect(log.mock.calls).toEqual([["Deleting a draft failed:", "ECONNREFUSED"]]);
  });
});
