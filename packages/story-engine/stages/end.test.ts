import { randomUUID } from "node:crypto";
import { jobStages, providerCalls } from "@swistory/shared/db/schema";
import type { JobKind } from "@swistory/shared/db/values";
import { eq } from "drizzle-orm";
import type { Book } from "../contract";
import { approveCover, approvePage, deleteBook, getBook, saveStory, setBookState, setPictureState } from "../store";
import { sampleDraft } from "../sample/book";
import { endJob, failRun, type Outcome } from "./end";
import { changeAsRun, claimJob, openStage, readJob, type Run } from "./job";
import { newPart, type Part, type Progress } from "./progress";
import { addJob, draftBook, openWorld, wholeBook } from "./testing";

const world = openWorld();
const stateOf = async (book: Book) => (await getBook(world.db, book.id))!.state;
const failed: Outcome = { state: "failed", code: "provider_down", message: "story.writeStory" };
const cancelled: Outcome = { state: "cancelled" };
const done: Outcome = { state: "done" };

/** A job a run has claimed. */
async function running(book: Book, kind: JobKind, progress: Partial<Progress> = {}) {
  const { id } = await addJob(world, book, { kind, progress });
  const run: Run = { jobId: id, runId: "run-1", resumes: progress.resumes ?? 0 };
  await claimJob(world.deps, run);
  return run;
}

/** A book being made, its story written and no picture yet. */
async function making(): Promise<Book> {
  const { id } = await draftBook(world);
  await setBookState(world.db, id, "making");
  await saveStory(world.db, id, sampleDraft);
  return (await getBook(world.db, id))!;
}

describe("the job's row", () => {
  it("holds how it ended and when, and the ending names its run", async () => {
    const { jobId } = await running(await making(), "book");
    expect(await endJob(world.deps, jobId, failed)).toEqual({ ended: true, refunded: false, runId: "run-1" });
    expect(await readJob(world.db, jobId)).toMatchObject({
      state: "failed",
      failureCode: "provider_down",
      failureMessage: "story.writeStory",
      finishedAt: world.clock.now,
    });
  });

  it("has no failure when it is done or cancelled", async () => {
    for (const outcome of [done, cancelled]) {
      const { jobId } = await running(await wholeBook(world, { state: "making" }), "book");
      await endJob(world.deps, jobId, outcome);
      expect(await readJob(world.db, jobId)).toMatchObject({
        state: outcome.state,
        failureCode: null,
        failureMessage: null,
        finishedAt: world.clock.now,
      });
    }
  });
});

describe("what was half made", () => {
  it.each([
    [cancelled, "skipped", "cancelled"],
    [failed, "failed", "provider_down"],
  ] as const)("is put back and its rows are closed: %o", async (outcome, status, code) => {
    const book = await making();
    const run = await running(book, "book");
    const stageId = await openStage(world.db, run, "pictures");
    await world.db.insert(providerCalls).values({
      jobId: run.jobId,
      stageId,
      capability: "picture",
      provider: "mock",
      model: "sample",
      inputHash: "x",
    });
    await changeAsRun(world.db, run, async (tx, job) => {
      job.progress.parts = [
        { ...newPart("page", 1), state: "making" },
        { ...newPart("voice", 1), state: "making" },
        { ...newPart("page", 2), state: "blocked", code: "picture_blocked" },
      ];
      await setPictureState(tx, book.pages[0]!.id, "making");
      await setPictureState(tx, book.pages[1]!.id, "blocked");
    });

    await endJob(world.deps, run.jobId, outcome);
    const job = await readJob(world.db, run.jobId);
    expect(job!.progress.parts.map((part) => part.state)).toEqual(["waiting", "waiting", "blocked"]);
    const pages = (await getBook(world.db, book.id))!.pages;
    expect(pages.slice(0, 2).map((page) => page.pictureState)).toEqual(["waiting", "blocked"]);
    expect(await world.db.select().from(jobStages).where(eq(jobStages.jobId, run.jobId))).toMatchObject([
      { status, failureCode: code, finishedAt: world.clock.now },
    ]);
    expect(await world.db.select().from(providerCalls).where(eq(providerCalls.jobId, run.jobId))).toMatchObject([
      { status: "failed", errorCode: "job_ended", finishedAt: world.clock.now },
    ]);
  });
});

describe("the book's state", () => {
  it("is in_review once its job is done", async () => {
    const book = await wholeBook(world, { state: "making" });
    await endJob(world.deps, (await running(book, "book")).jobId, done);
    expect(await stateOf(book)).toBe("in_review");
  });

  it("is approved when every page and the cover were approved while it was being made", async () => {
    const book = await wholeBook(world, { state: "making" });
    for (const page of book.pages) await approvePage(world.db, page.id, page);
    await approveCover(world.db, book.id, book);
    expect(await stateOf(book)).toBe("making");
    await endJob(world.deps, (await running(book, "book")).jobId, done);
    expect(await stateOf(book)).toBe("approved");
  });

  it("stays in_review when only the cover is not approved", async () => {
    const book = await wholeBook(world, { state: "making" });
    for (const page of book.pages) await approvePage(world.db, page.id, page);
    await endJob(world.deps, (await running(book, "book")).jobId, done);
    expect(await stateOf(book)).toBe("in_review");
  });

  it.each([failed, cancelled])("is failed when its job is not done: %o", async (outcome) => {
    const book = await making();
    await endJob(world.deps, (await running(book, "book")).jobId, outcome);
    expect(await stateOf(book)).toBe("failed");
  });

  it.each([done, failed, cancelled])("is left alone by a missing pictures job: %o", async (outcome) => {
    const book = await wholeBook(world);
    await endJob(world.deps, (await running(book, "book", { mode: "missing_pictures" })).jobId, outcome);
    expect(await stateOf(book)).toBe("in_review");
  });

  it.each(["characters", "page_picture", "cover", "page_words", "narration"] as const)(
    "is left alone by a %s job",
    async (kind) => {
      const book = await wholeBook(world, { state: "approved" });
      for (const outcome of [done, failed]) await endJob(world.deps, (await running(book, kind)).jobId, outcome);
      expect(await stateOf(book)).toBe("approved");
    },
  );
});

describe("the refund", () => {
  const charged = randomUUID();
  it.each([
    ["failed before the pictures", failed, { chargedJobId: charged }, true],
    ["failed after the pictures", failed, { chargedJobId: charged, picturesStarted: true }, true],
    ["cancelled before the pictures", cancelled, { chargedJobId: charged }, true],
    ["cancelled after the pictures", cancelled, { chargedJobId: charged, picturesStarted: true }, false],
    ["failed with nothing charged", failed, { chargedJobId: null }, false],
    ["cancelled with nothing charged", cancelled, { chargedJobId: null }, false],
  ] as const)("%s", async (_name, outcome, progress, refunded) => {
    const { jobId } = await running(await making(), "book", progress);
    expect(await endJob(world.deps, jobId, outcome)).toMatchObject({ ended: true, refunded });
    expect(world.credits.calls).toEqual(refunded ? [{ type: "refund", chargedJobId: charged }] : []);
  });

  it("never comes with a job that is done", async () => {
    const { jobId } = await running(await wholeBook(world, { state: "making" }), "book", { chargedJobId: charged });
    expect(await endJob(world.deps, jobId, done)).toMatchObject({ refunded: false });
    expect(world.credits.calls).toEqual([]);
  });

  it("comes once, and only the first of two endings wins", async () => {
    const book = await making();
    const { jobId } = await running(book, "book", { chargedJobId: charged });
    const endings = await Promise.all([endJob(world.deps, jobId, cancelled), endJob(world.deps, jobId, failed)]);
    expect(endings.filter((ending) => ending.ended)).toHaveLength(1);
    expect(world.credits.calls).toEqual([{ type: "refund", chargedJobId: charged }]);
    const first = await readJob(world.db, jobId);
    expect(await endJob(world.deps, jobId, done)).toEqual({ ended: false });
    expect(await readJob(world.db, jobId)).toEqual(first);
  });

  it("that cannot be given undoes the ending", async () => {
    const book = await making();
    const { jobId } = await running(book, "book", { chargedJobId: charged });
    const credits = { ...world.credits, refund: () => Promise.reject(new Error("no")) };
    await expect(endJob({ ...world.deps, credits }, jobId, failed)).rejects.toThrow("no");
    expect(await readJob(world.db, jobId)).toMatchObject({ state: "running", finishedAt: null });
    expect(await stateOf(book)).toBe("making");
  });
});

describe("a rewrite whose run dies for good", () => {
  const rewrite = async (words: Part["state"], voice: Part["state"]) => {
    const parts = [{ ...newPart("words", 1), state: words }, { ...newPart("voice", 1), state: voice }];
    const chargedJobId = randomUUID();
    const book = await wholeBook(world);
    const { id: jobId } = await addJob(world, book, { kind: "page_words", progress: { parts, chargedJobId } });
    const run: Run = { jobId, runId: "run-1", resumes: 0 };
    await claimJob(world.deps, run);
    return { run, chargedJobId };
  };

  it("is done once its words are saved: nothing comes back, and its open rows are closed", async () => {
    const { run } = await rewrite("done", "waiting");
    await openStage(world.db, run, "voice");
    await changeAsRun(world.db, run, async (_tx, job) => void (job.progress.parts[1]!.state = "making"));

    await failRun(world.deps, run);
    const job = await readJob(world.db, run.jobId);
    expect(job).toMatchObject({ state: "done", failureCode: null, failureMessage: null, finishedAt: world.clock.now });
    expect(job!.progress.parts.map((part) => part.state)).toEqual(["done", "waiting"]);
    expect(await world.db.select().from(jobStages).where(eq(jobStages.jobId, run.jobId))).toMatchObject([
      { status: "skipped", finishedAt: world.clock.now },
    ]);
    expect(world.credits.calls).toEqual([]);
  });

  it("fails and is refunded while its words are not saved", async () => {
    const { run, chargedJobId } = await rewrite("waiting", "waiting");
    await failRun(world.deps, run);
    expect(await readJob(world.db, run.jobId)).toMatchObject({ state: "failed", failureCode: "run_failed" });
    expect(world.credits.calls).toEqual([{ type: "refund", chargedJobId }]);
  });
});

describe("who may end a job", () => {
  it("not a run that lost it: an old count or another run's id changes nothing", async () => {
    const book = await making();
    const run = await running(book, "book", { resumes: 1, chargedJobId: randomUUID() });
    const before = await readJob(world.db, run.jobId);
    expect(await endJob(world.deps, run.jobId, failed, { ...run, resumes: 0 })).toEqual({ ended: false });
    expect(await endJob(world.deps, run.jobId, failed, { ...run, runId: "run-0" })).toEqual({ ended: false });
    await failRun(world.deps, { ...run, resumes: 0 });
    expect(await readJob(world.db, run.jobId)).toEqual(before);
    expect(await stateOf(book)).toBe("making");
    expect(world.credits.calls).toEqual([]);
  });

  it("its own run, also before that run has claimed it", async () => {
    const book = await making();
    const { id: jobId } = await addJob(world, book, { kind: "book" });
    await failRun(world.deps, { jobId, runId: "run-1", resumes: 0 });
    expect(await readJob(world.db, jobId)).toMatchObject({ state: "failed", failureCode: "run_failed" });
    expect(await stateOf(book)).toBe("failed");
  });

  it("nobody, once the book is deleted", async () => {
    const book = await making();
    const { jobId } = await running(book, "book");
    await deleteBook(world.db, world.files, book.id);
    expect(await endJob(world.deps, jobId, failed)).toEqual({ ended: false });
  });
});
