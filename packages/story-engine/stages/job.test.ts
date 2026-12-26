import { randomUUID } from "node:crypto";
import { jobs, jobStages, providerCalls } from "@swistory/shared/db/schema";
import { asc, eq } from "drizzle-orm";
import type { Book } from "../contract";
import { deleteBook, getBook, saveStory, setPictureState } from "../store";
import { sampleDraft } from "../sample/book";
import {
  bookJobs,
  changeAsRun,
  changeJob,
  claimJob,
  closeStage,
  isOpen,
  JobEnded,
  openStage,
  readJob,
  taskOf,
  type Run,
} from "./job";
import { newPart } from "./progress";
import { addJob, draftBook, openWorld } from "./testing";

const world = openWorld();
const stagesOf = (jobId: string) =>
  world.db.select().from(jobStages).where(eq(jobStages.jobId, jobId)).orderBy(asc(jobStages.attempt));
const runOf = (jobId: string, runId = "run-1", resumes = 0): Run => ({ jobId, runId, resumes });

/** A job that a run has claimed. */
async function running() {
  const book = await draftBook(world);
  const run = runOf((await addJob(world, book, { kind: "book" })).id);
  await claimJob(world.deps, run);
  return { book, run };
}

async function written(): Promise<Book> {
  const { id } = await draftBook(world);
  await saveStory(world.db, id, sampleDraft);
  return (await getBook(world.db, id))!;
}

describe("reading", () => {
  it("knows an open job and the task of a kind", () => {
    expect((["queued", "running", "done", "failed", "cancelled"] as const).filter(isOpen)).toEqual(["queued", "running"]);
    expect((["book", "characters"] as const).map(taskOf)).toEqual(["make-book", "make-book"]);
    expect((["page_picture", "cover", "page_words", "narration"] as const).map(taskOf)).toEqual(
      Array(4).fill("make-part"),
    );
  });

  it("gives a book's jobs, the newest first, and no other book's", async () => {
    const book = await draftBook(world);
    const first = await addJob(world, book, { kind: "book", state: "failed" });
    const second = await addJob(world, book, { kind: "cover" });
    await addJob(world, await draftBook(world), { kind: "book" });
    expect(await bookJobs(world.db, book.id)).toEqual([second, first]);
  });

  it("is null for a job that is gone, and refuses a progress of another shape", async () => {
    expect(await readJob(world.db, randomUUID())).toBeNull();
    const { id } = await addJob(world, await draftBook(world), { kind: "book" });
    await world.db.update(jobs).set({ progress: { parts: "all" } }).where(eq(jobs.id, id));
    await expect(readJob(world.db, id)).rejects.toThrow();
  });
});

describe("claimJob", () => {
  it("makes the job this run's", async () => {
    const { id } = await addJob(world, await draftBook(world), { kind: "book" });
    const claimed = await claimJob(world.deps, runOf(id));
    expect(claimed).toMatchObject({ id, state: "running", runId: "run-1", startedAt: world.clock.now });
    expect(await readJob(world.db, id)).toMatchObject({ state: "running", runId: "run-1", startedAt: world.clock.now });
  });

  it("is null when the job is gone or has ended", async () => {
    expect(await claimJob(world.deps, runOf(randomUUID()))).toBeNull();
    const book = await draftBook(world);
    for (const state of ["done", "failed", "cancelled"] as const) {
      const job = await addJob(world, book, { kind: "book", state });
      expect(await claimJob(world.deps, runOf(job.id)), state).toBeNull();
      expect(await readJob(world.db, job.id)).toEqual(job);
    }
  });

  it("lets the same run claim again: its first start stays, and what was half made is put back", async () => {
    const book = await written();
    const { id } = await addJob(world, book, {
      kind: "book",
      progress: {
        parts: [
          { ...newPart("page", 1), state: "done" },
          { ...newPart("page", 2), state: "making" },
          { ...newPart("page", 3), state: "failed", code: "provider_down" },
        ],
      },
    });
    const run = runOf(id);
    const first = world.clock.now;
    await claimJob(world.deps, run);
    await setPictureState(world.db, book.pages[1]!.id, "making");
    await changeAsRun(world.db, run, async (_tx, job) => {
      job.progress.parts[1]!.state = "making";
    });
    const stageId = await openStage(world.db, run, "pictures");
    const call = { jobId: id, stageId, capability: "picture", provider: "mock", model: "sample", inputHash: "x" } as const;
    await world.db.insert(providerCalls).values([call, { ...call, status: "done" }]);

    world.clock.now = new Date(first.getTime() + 60_000);
    const again = await claimJob(world.deps, run);
    expect(again).toMatchObject({ state: "running", startedAt: first });
    expect(again!.progress.parts.map((part) => part.state)).toEqual(["done", "waiting", "failed"]);
    expect((await readJob(world.db, id))!.progress).toEqual(again!.progress);
    expect((await getBook(world.db, book.id))!.pages[1]!.pictureState).toBe("waiting");
    expect(await stagesOf(id)).toMatchObject([
      { status: "failed", failureCode: "run_lost", finishedAt: world.clock.now },
    ]);
    const calls = await world.db.select().from(providerCalls).where(eq(providerCalls.jobId, id));
    expect(calls.map(({ status, errorCode }) => [status, errorCode]).sort()).toEqual([
      ["done", null],
      ["failed", "job_ended"],
    ]);
  });

  it("refuses an old run once a new one took over, and the old run can write nothing", async () => {
    const { book, run: old } = await running();
    // What the sweeper does when it thinks the run is dead.
    await changeJob(world.db, old.jobId, () => true, async (tx, job) => {
      job.progress.resumes += 1;
      await tx.update(jobs).set({ state: "queued", runId: null }).where(eq(jobs.id, job.id));
    });
    expect(await claimJob(world.deps, old)).toBeNull();

    const next = runOf(old.jobId, "run-2", 1);
    expect(await claimJob(world.deps, next)).toMatchObject({ runId: "run-2" });
    expect(await claimJob(world.deps, old)).toBeNull();

    const work = vi.fn();
    await expect(changeAsRun(world.db, old, work)).rejects.toThrow(JobEnded);
    expect(work).not.toHaveBeenCalled();
    await expect(openStage(world.db, old, "story")).rejects.toThrow(JobEnded);
    expect(await readJob(world.db, old.jobId)).toMatchObject({ runId: "run-2", bookId: book.id, state: "running" });
  });
});

describe("a guarded change", () => {
  it("gives the work the book and the job, and saves the progress it changed", async () => {
    const { book, run } = await running();
    const answer = await changeAsRun(world.db, run, async (_tx, job, its) => {
      job.progress.parts.push(newPart("story"));
      return its.id;
    });
    expect(answer).toBe(book.id);
    expect((await readJob(world.db, run.jobId))!.progress.parts).toEqual([newPart("story")]);
  });

  it("undoes everything when the work throws", async () => {
    const { run } = await running();
    const work = changeAsRun(world.db, run, async (tx, job) => {
      job.progress.picturesStarted = true;
      await tx.update(jobs).set({ failureCode: "run_failed" }).where(eq(jobs.id, job.id));
      throw new Error("stop");
    });
    await expect(work).rejects.toThrow("stop");
    expect(await readJob(world.db, run.jobId)).toMatchObject({ failureCode: null, progress: { picturesStarted: false } });
  });

  it("is refused once the job has ended or its book is deleted", async () => {
    const { book, run } = await running();
    await world.db.update(jobs).set({ state: "cancelled" }).where(eq(jobs.id, run.jobId));
    await expect(changeAsRun(world.db, run, async () => {})).rejects.toThrow(JobEnded);
    await deleteBook(world.db, world.files, book.id);
    await expect(changeJob(world.db, run.jobId, () => true, async () => {})).rejects.toThrow(JobEnded);
  });
});

describe("stages", () => {
  it("counts the attempts of each kind by itself", async () => {
    const { run } = await running();
    const first = await openStage(world.db, run, "story");
    await closeStage(world.db, run, first, {
      status: "failed",
      output: { made: 1, failed: 1, blocked: 0 },
      code: "provider_down",
    });
    await openStage(world.db, run, "cover");
    await openStage(world.db, run, "story");
    const rows = await stagesOf(run.jobId);
    expect(rows.filter((row) => row.kind === "cover")).toMatchObject([{ attempt: 1, status: "running" }]);
    expect(rows.filter((row) => row.kind === "story")).toMatchObject([
      {
        id: first,
        attempt: 1,
        status: "failed",
        output: { made: 1, failed: 1, blocked: 0 },
        failureCode: "provider_down",
        startedAt: expect.any(Date),
        finishedAt: expect.any(Date),
      },
      { attempt: 2, status: "running", finishedAt: null },
    ]);
  });
});
