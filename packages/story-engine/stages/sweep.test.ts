import { jobs } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { Book } from "../contract";
import { getBook } from "../store";
import { cancelMaking } from "./cancel";
import { claimJob } from "./job";
import { startBook } from "./start";
import { draftBook, jobIdOf, openWorld, rowsOf } from "./testing";
import { age, HOUR, MINUTE, sweep } from "./testing-sweep";

// The sweeper and the jobs that have no run. The jobs whose run has ended are in sweep-runs.test.ts.

const world = openWorld();
// The sweeper looks at every open job, also at one an earlier test left.
beforeEach(async () => {
  await world.db.delete(jobs);
});

const read = async (book: Book) => (await getBook(world.db, book.id))!;
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });

/** A new job whose run could not be started. */
async function unstarted() {
  const book = await draftBook(world);
  world.runs.down = true;
  const jobId = await jobIdOf(startBook(world.deps, asked(book)));
  world.runs.down = false;
  return { book, jobId };
}

describe("a job with no run", () => {
  it("is started once it has waited two minutes, and keeps its count", async () => {
    const { jobId } = await unstarted();
    await age(world, jobId, { updated: 2 * MINUTE });
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 1, failed: 0 });
    expect(world.runs.started).toEqual([{ task: "make-book", jobId, resumes: 0 }]);
    const { job } = await rowsOf(world, jobId);
    expect(job).toMatchObject({ state: "queued", runId: "run-1" });
    expect(job.progress.resumes).toBe(0);
  });

  it("is left alone before that", async () => {
    const { jobId } = await unstarted();
    await age(world, jobId, { updated: 2 * MINUTE - 1 });
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 0, failed: 0 });
    expect(world.runs.started).toEqual([]);
  });

  it("stays queued while it cannot be started, short of 24 hours", async () => {
    const { jobId } = await unstarted();
    await age(world, jobId, { updated: 2 * MINUTE, created: 24 * HOUR - 1 });
    world.runs.down = true;
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 0, failed: 0 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "queued", runId: null });
    expect(world.credits.calls.filter((call) => call.type === "refund")).toEqual([]);
  });

  it("fails as lost when it could not be started for 24 hours, and gives the credits back", async () => {
    const { book, jobId } = await unstarted();
    await age(world, jobId, { updated: 2 * MINUTE, created: 24 * HOUR });
    world.runs.down = true;
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 0, failed: 1 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "failed", failureCode: "run_lost" });
    expect((await read(book)).state).toBe("failed");
    expect(world.credits.calls.filter((call) => call.type === "refund")).toEqual([
      { type: "refund", chargedJobId: jobId },
    ]);
  });

  it("that is 24 hours old is started, not failed, when that works", async () => {
    const { jobId } = await unstarted();
    await age(world, jobId, { updated: 2 * MINUTE, created: 48 * HOUR });
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 1, failed: 0 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "queued", runId: "run-1" });
  });

  it("that a run claims meanwhile is left to it", async () => {
    const { jobId } = await unstarted();
    await age(world, jobId, { updated: 2 * MINUTE, created: 24 * HOUR });
    // The run was started after all, and claims the job, but the answer never arrives.
    world.runs.start = async () => {
      await claimJob(world.deps, { jobId, runId: "run-9", resumes: 0 });
      throw new Error("No answer");
    };
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 0, failed: 0 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "running", runId: "run-9", failureCode: null });
  });

  it("that is cancelled while its run is started is not counted, and the run is stopped", async () => {
    const { book, jobId } = await unstarted();
    await age(world, jobId, { updated: 2 * MINUTE });
    const start = world.runs.start;
    world.runs.start = async (input) => {
      const runId = await start(input);
      await cancelMaking(world.deps, asked(book));
      return runId;
    };
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 0, failed: 0 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "cancelled", runId: null });
    expect(world.runs.cancelled).toEqual(["run-1"]);
  });

  it("whose run started but never answered gets that same run's id from the next sweep", async () => {
    const { jobId } = await unstarted();
    await age(world, jobId, { updated: 2 * MINUTE });
    const start = world.runs.start;
    world.runs.start = async (input) => {
      await start(input);
      throw new Error("No answer");
    };
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 0, failed: 0 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "queued", runId: null });

    world.runs.start = start;
    world.clock.now = new Date(world.clock.now.getTime() + 2 * MINUTE);
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 1, failed: 0 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "queued", runId: "run-1" });
    expect(world.runs.started).toEqual([{ task: "make-book", jobId, resumes: 0 }]);
  });
});

describe("the sweep", () => {
  it("takes the open jobs only, the one that has waited longest first", async () => {
    const [newer, older, over] = [await unstarted(), await unstarted(), await unstarted()];
    await age(world, newer.jobId, { updated: 3 * MINUTE });
    await age(world, older.jobId, { updated: 5 * MINUTE });
    await world.db.update(jobs).set({ state: "done" }).where(eq(jobs.id, over.jobId));
    expect(await sweep(world)).toEqual({ looked: 2, restarted: 2, failed: 0 });
    expect(world.runs.started.map((run) => run.jobId)).toEqual([older.jobId, newer.jobId]);
  });

  it("goes on after a job that throws, and logs only its code", async () => {
    const [broken, next] = [await unstarted(), await unstarted()];
    await world.db.update(jobs).set({ runId: "run-gone", updatedAt: new Date(0) }).where(eq(jobs.id, broken.jobId));
    await age(world, next.jobId, { updated: 3 * MINUTE });
    world.runs.look = async () => {
      throw new TypeError("Hannah is in this message");
    };
    expect(await sweep(world)).toEqual({ looked: 2, restarted: 1, failed: 0 });
    expect(world.logs.at(-1)).toEqual({ event: "sweep_failed", jobId: broken.jobId, code: "TypeError" });
    expect((await rowsOf(world, next.jobId)).job.runId).toBe("run-1");
  });
});
