import { randomUUID } from "node:crypto";
import { jobs } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { getBookFiles, makeSampleBook, sampleBook } from "@swistory/story-engine/sample";
import { createBook, ensureAccount, setCoverArt } from "@swistory/story-engine/store";
import { openTestDb, testDb } from "@/testing/db";
import { cancelMaking, getMaking, getOpenParts, startBook, startPagePicture } from "./making";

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

openTestDb();

const newAccount = async () => {
  const id = await addAuthUser(testDb().client);
  await ensureAccount(testDb().db, { id, email: "parent@example.com" });
  return id;
};
/** The whole sample book, as the account's own copy. */
const newWholeBook = async (accountId: string) => {
  const files = getBookFiles({ urlForSample: (key) => key });
  return { accountId, bookId: (await makeSampleBook(testDb().db, files, accountId)).id };
};
const newDraft = async (accountId: string) => ({
  accountId,
  bookId: (await createBook(testDb().db, accountId, sampleBook)).id,
});

beforeEach(() => {
  vi.resetAllMocks();
  isConfigured = true;
  triggerRuns.start.mockImplementation(async () => `run_${randomUUID()}`);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("the making job, as the screens call it", () => {
  it("starts a book of the account's own, shows it, and cancels it", async () => {
    const asked = await newDraft(await newAccount());
    triggerRuns.start.mockResolvedValue("run_abc");

    const started = await startBook(asked);
    expect(started).toEqual({ ok: true, jobId: expect.any(String) });
    const { jobId } = started as { jobId: string };
    expect(triggerRuns.start.mock.calls).toEqual([[{ task: "make-book", jobId, resumes: 0 }]]);
    expect(await getMaking(asked)).toMatchObject({ jobId, status: "making", cancel: { allowed: true } });

    expect(await cancelMaking(asked)).toEqual({ ok: true, creditsBack: true });
    expect(triggerRuns.cancel.mock.calls).toEqual([["run_abc"]]);
    expect(await getMaking(asked)).toMatchObject({ jobId, status: "stopped" });
  });

  it("does not find another account's book", async () => {
    const { bookId } = await newDraft(await newAccount());
    const asked = { accountId: await newAccount(), bookId };

    expect(await startBook(asked)).toEqual({ ok: false, reason: "not_found" });
    expect(await cancelMaking(asked)).toEqual({ ok: false, reason: "not_found" });
    expect(await getMaking(asked)).toBeNull();
    expect(await getOpenParts(asked)).toBeNull();
    expect(triggerRuns.start).not.toHaveBeenCalled();
  });

  it("starts nothing when background runs are not switched on", async () => {
    isConfigured = false;
    const asked = await newDraft(await newAccount());

    expect(await startBook(asked)).toEqual({ ok: false, reason: "not_switched_on" });
    expect(await getMaking(asked)).toBeNull();
  });

  it("starts one page's picture on the other task", async () => {
    const asked = await newWholeBook(await newAccount());

    expect(await startPagePicture({ ...asked, pageNumber: 2 })).toMatchObject({ ok: true });
    expect(triggerRuns.start.mock.calls).toEqual([[expect.objectContaining({ task: "make-part" })]]);
    const parts = await getOpenParts(asked);
    expect(parts!.pages.map(({ open }) => open)).toEqual([null, "page_picture", null, null, null, null]);
  });

  it("gives a picture the address this app serves it at", async () => {
    const asked = await newWholeBook(await newAccount());
    // The copy has files of its own; this one is the sample's.
    await setCoverArt(testDb().db, asked.bookId, sampleBook.cover.art);
    const progress = {
      mode: "whole",
      parts: [],
      voiceId: "voice",
      picturesStarted: true,
      chargedJobId: null,
      resumes: 0,
      changes: [],
    };
    await testDb().db.insert(jobs).values({ ...asked, kind: "book", state: "done", progress });

    const making = await getMaking(asked);
    expect(making!.cover).toEqual({
      state: "ready",
      picture: { key: "sample/cover.png", url: "/sample-files/cover.png" },
    });
  });

  it("logs a start that did not reach the background runs by its code, and still answers", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue();
    triggerRuns.start.mockRejectedValue(Object.assign(new Error("Hannah and the sheep"), { code: "ECONNREFUSED" }));
    const asked = await newDraft(await newAccount());

    const started = await startBook(asked);
    expect(started).toMatchObject({ ok: true });
    const { jobId } = started as { jobId: string };
    expect(error.mock.calls).toEqual([["start_failed", { jobId, code: "ECONNREFUSED" }]]);
  });
});
