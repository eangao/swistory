import { randomUUID } from "node:crypto";
import { jobs } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { eq } from "drizzle-orm";
import type { Book } from "../contract";
import { ensureAccount, getBook, saveStory, setBookState, setCoverArtState, setPictureState } from "../store";
import { sampleDraft } from "../sample/book";
import { cancelMaking } from "./cancel";
import { endJob } from "./end";
import { bookJobs, changeJob, claimJob, readJob } from "./job";
import { launchJob } from "./launch";
import type { Part } from "./progress";
import { startBook, startMissingPictures, type Started } from "./start";
import { addJob, draftBook, honestyChoices, openWorld, wholeBook } from "./testing";

const world = openWorld();
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const names = (parts: Part[]) => parts.map((part) => (part.number === null ? part.kind : `${part.kind}:${part.number}`));

async function jobOf(started: Started) {
  if (!started.ok) throw new Error(`Refused: ${started.reason}`);
  return (await readJob(world.db, started.jobId))!;
}

/** Every part is there, and its job did not end well. */
async function wholeButFailed(): Promise<Book> {
  const book = await wholeBook(world, { state: "making" });
  await setBookState(world.db, book.id, "failed");
  return read(book);
}

/** The story is written and nothing is drawn. */
async function writtenButFailed(): Promise<Book> {
  const book = await draftBook(world);
  await setBookState(world.db, book.id, "making");
  await saveStory(world.db, book.id, sampleDraft);
  await setBookState(world.db, book.id, "failed");
  return read(book);
}

describe("a new book", () => {
  it("is charged, moves to making, and its run starts", async () => {
    const book = await draftBook(world);
    const job = await jobOf(await startBook(world.deps, asked(book)));
    expect(job).toMatchObject({
      kind: "book",
      state: "queued",
      runId: "run-1",
      pageId: null,
      accountId: world.accountId,
      createdAt: world.clock.now,
      progress: { mode: "whole", chargedJobId: job.id, picturesStarted: false, resumes: 0, changes: [] },
    });
    expect(names(job.progress.parts)).toEqual(["story", "check"]);
    expect((await read(book)).state).toBe("making");
    expect(world.credits.calls).toEqual([{ type: "charge", jobId: job.id, priceCode: `cost:book:${book.pageCount}` }]);
    expect(world.runs.started).toEqual([{ task: "make-book", jobId: job.id, resumes: 0 }]);
  });

  it("has nothing to check when it is not a Bible story", async () => {
    const job = await jobOf(await startBook(world.deps, asked(await draftBook(world, honestyChoices))));
    expect(names(job.progress.parts)).toEqual(["story"]);
  });

  it("starts once when it is asked for twice at the same moment", async () => {
    const book = await draftBook(world);
    const both = await Promise.all([startBook(world.deps, asked(book)), startBook(world.deps, asked(book))]);
    expect(both.filter((started) => started.ok)).toHaveLength(1);
    expect(both).toContainEqual({ ok: false, reason: "busy" });
    expect(await bookJobs(world.db, book.id)).toHaveLength(1);
    expect(world.credits.calls).toHaveLength(1);
    expect(world.runs.started).toHaveLength(1);
  });
});

describe("a book is refused", () => {
  const refused = (reason: string) => ({ ok: false, reason });

  it("when background runs are not switched on", async () => {
    const book = await draftBook(world);
    expect(await startBook({ ...world.deps, runs: null }, asked(book))).toEqual(refused("not_switched_on"));
    expect(await bookJobs(world.db, book.id)).toEqual([]);
  });

  it("when it or the account is not there, or it is another's", async () => {
    const book = await draftBook(world);
    const { accountId } = world;
    expect(await startBook(world.deps, { accountId, bookId: randomUUID() })).toEqual(refused("not_found"));
    expect(await startBook(world.deps, { accountId, bookId: "no-id" })).toEqual(refused("not_found"));
    expect(await startBook(world.deps, { accountId: randomUUID(), bookId: book.id })).toEqual(refused("not_found"));
    const other = await addAuthUser(world.test.client);
    await ensureAccount(world.db, { id: other, email: "other@example.com" });
    expect(await startBook(world.deps, { accountId: other, bookId: book.id })).toEqual(refused("not_found"));
  });

  it("when it is already made", async () => {
    for (const state of ["in_review", "approved"] as const) {
      expect(await startBook(world.deps, asked(await wholeBook(world, { state })))).toEqual(refused("wrong_state"));
    }
  });

  it("when its passage is not there", async () => {
    const book = await writtenButFailed();
    await addJob(world, book, { kind: "book", state: "failed", failureCode: "passage_missing" });
    expect(await startBook(world.deps, asked(book))).toEqual(refused("wrong_state"));
  });

  it("without enough credits, and nothing is left behind", async () => {
    world.credits.enough = false;
    const book = await draftBook(world);
    expect(await startBook(world.deps, asked(book))).toEqual(refused("not_enough_credits"));
    expect(await bookJobs(world.db, book.id)).toEqual([]);
    expect((await read(book)).state).toBe("draft");
    expect(world.runs.started).toEqual([]);
  });
});

describe("a book that was not finished", () => {
  it("is tried again as a new book after a failure, with what is there kept", async () => {
    const book = await writtenButFailed();
    const last = await addJob(world, book, {
      kind: "book",
      state: "failed",
      failureCode: "provider_down",
      progress: { chargedJobId: randomUUID(), picturesStarted: true },
    });
    const job = await jobOf(await startBook(world.deps, asked(book)));
    expect(names(job.progress.parts)).toEqual([
      "check",
      ...book.characters.map((each) => `character:${each.position}`),
      "cover",
      ...book.pages.map((page) => `page:${page.pageNumber}`),
      ...book.pages.map((page) => `voice:${page.pageNumber}`),
    ]);
    expect(job.progress).toMatchObject({ chargedJobId: job.id, picturesStarted: false });
    expect(world.credits.calls).toMatchObject([{ type: "charge", priceCode: `cost:book:${book.pageCount}` }]);
    expect((await read(book)).state).toBe("making");
    // The last job is always the last, even where two clocks disagree.
    expect(job.createdAt.getTime()).toBeGreaterThan(last.createdAt.getTime());
    expect((await bookJobs(world.db, book.id))[0]!.id).toBe(job.id);
  });

  it("is carried on for free after a cancel once pictures started, however often", async () => {
    const book = await draftBook(world);
    const first = await jobOf(await startBook(world.deps, asked(book)));
    await saveStory(world.db, book.id, sampleDraft);
    await changeJob(world.db, first.id, () => true, async (_tx, job) => {
      job.progress.picturesStarted = true;
    });
    expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: false });

    for (let again = 0; again < 2; again += 1) {
      const job = await jobOf(await startBook(world.deps, asked(book)));
      expect(job.progress).toMatchObject({ chargedJobId: first.id, picturesStarted: true });
      expect((await read(book)).state).toBe("making");
      expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: false });
    }
    expect(world.credits.calls).toHaveLength(1);
  });

  it("gives back the first charge when a carry on fails", async () => {
    const book = await writtenButFailed();
    const chargedJobId = randomUUID();
    await addJob(world, book, { kind: "book", state: "cancelled", progress: { chargedJobId, picturesStarted: true } });
    const job = await jobOf(await startBook(world.deps, asked(book)));
    await endJob(world.deps, job.id, { state: "failed", code: "provider_down", message: "x" });
    expect(world.credits.calls).toEqual([{ type: "refund", chargedJobId }]);
  });

  it("is finished at once, for free and with no run, when nothing is left to make", async () => {
    const book = await wholeButFailed();
    await addJob(world, book, { kind: "book", state: "failed", failureCode: "run_lost" });
    const job = await jobOf(await startBook(world.deps, asked(book)));
    expect(job).toMatchObject({ state: "done", finishedAt: world.clock.now, runId: null });
    expect(job.progress).toMatchObject({ parts: [], chargedJobId: null });
    expect((await read(book)).state).toBe("in_review");
    expect(world.credits.calls).toEqual([]);
    expect(world.runs.started).toEqual([]);
  });
});

describe("missing pictures", () => {
  it("are made for free while the book stays in review", async () => {
    const book = await wholeBook(world);
    for (const index of [1, 3]) await setPictureState(world.db, book.pages[index]!.id, "failed");
    await setCoverArtState(world.db, book.id, "failed");
    const job = await jobOf(await startMissingPictures(world.deps, asked(book)));
    expect(names(job.progress.parts)).toEqual(["cover", "page:2", "page:4"]);
    expect(job).toMatchObject({ kind: "book", progress: { mode: "missing_pictures", chargedJobId: null } });
    expect((await read(book)).state).toBe("in_review");
    expect(world.credits.calls).toEqual([]);
    expect(world.runs.started).toMatchObject([{ task: "make-book" }]);
  });

  it("are refused when none is missing or the book is not in review", async () => {
    const start = (book: Book) => startMissingPictures(world.deps, asked(book));
    expect(await start(await wholeBook(world))).toEqual({ ok: false, reason: "nothing_to_do" });
    expect(await start(await wholeBook(world, { state: "approved" }))).toEqual({ ok: false, reason: "wrong_state" });
    expect(await start(await draftBook(world))).toEqual({ ok: false, reason: "wrong_state" });
  });
});

describe("the run", () => {
  it("that cannot be started leaves the job queued, and the grown-up sees no error", async () => {
    world.runs.down = true;
    const job = await jobOf(await startBook(world.deps, asked(await draftBook(world))));
    expect(job).toMatchObject({ state: "queued", runId: null });
    expect(world.logs).toEqual([{ event: "start_failed", jobId: job.id, code: "Error" }]);

    world.runs.down = false;
    await launchJob(world.deps, job.id);
    expect(await readJob(world.db, job.id)).toMatchObject({ runId: "run-1" });
  });

  it("that claims the job before its id is saved is left to work", async () => {
    const start = async (input: Parameters<typeof world.runs.start>[0]) => {
      const runId = await world.runs.start(input);
      await claimJob(world.deps, { ...input, runId });
      return runId;
    };
    const deps = { ...world.deps, runs: { ...world.runs, start } };
    const job = await jobOf(await startBook(deps, asked(await draftBook(world))));
    expect(job).toMatchObject({ state: "running", runId: "run-1" });
    expect(world.runs.cancelled).toEqual([]);
  });

  it("that did all its work before its id is saved is not cancelled", async () => {
    const start = async (input: Parameters<typeof world.runs.start>[0]) => {
      const runId = await world.runs.start(input);
      await claimJob(world.deps, { ...input, runId });
      await endJob(world.deps, input.jobId, { state: "failed", code: "provider_down", message: "x" });
      return runId;
    };
    const deps = { ...world.deps, runs: { ...world.runs, start } };
    await startBook(deps, asked(await draftBook(world)));
    expect(world.runs.cancelled).toEqual([]);
  });

  it("is not started for a job that has one, has ended, or is gone", async () => {
    const book = await draftBook(world);
    const job = await jobOf(await startBook(world.deps, asked(book)));
    await launchJob(world.deps, job.id);
    await world.db.update(jobs).set({ state: "cancelled", runId: null }).where(eq(jobs.id, job.id));
    await launchJob(world.deps, job.id);
    await launchJob(world.deps, randomUUID());
    expect(world.runs.started).toHaveLength(1);
  });

  it("starts once for one job, even when its id was not saved the first time", async () => {
    const job = await jobOf(await startBook(world.deps, asked(await draftBook(world))));
    await world.db.update(jobs).set({ runId: null }).where(eq(jobs.id, job.id));
    await launchJob(world.deps, job.id);
    expect(await readJob(world.db, job.id)).toMatchObject({ runId: "run-1" });
    expect(world.runs.started).toHaveLength(1);
  });
});
