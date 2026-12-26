import { randomUUID } from "node:crypto";
import { jobs } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { Book } from "../contract";
import { getBook } from "../store";
import { changeJob } from "./job";
import { newPart } from "./progress";
import { runJob, RunError } from "./run";
import { startBook } from "./start";
import { addJob, draftBook, filesOf, jobIdOf, openWorld, rowsOf, runIt, wholeBook } from "./testing";
import { fakeProviders } from "./testing-fakes";
import { ago, ended, goneMidway, MINUTE, sweep } from "./testing-sweep";

// The sweeper and the jobs whose run has ended without ending them.

const world = openWorld();
// The sweeper looks at every open job, also at one an earlier test left.
beforeEach(async () => {
  await world.db.delete(jobs);
});

const read = async (book: Book) => (await getBook(world.db, book.id))!;
const start = (book: Book) => jobIdOf(startBook(world.deps, { accountId: world.accountId, bookId: book.id }));
const refunds = () => world.credits.calls.filter((call) => call.type === "refund");
const NOTHING = { looked: 1, restarted: 0, failed: 0 };

/** A job with the run `run-1`, which has not claimed it. */
const started = async () => start(await draftBook(world));

/** A job whose run was stopped by our own stand-in for a crash, after some of its parts. */
async function halfMade() {
  const book = await draftBook(world);
  const jobId = await start(book);
  const providers = fakeProviders();
  const deps = goneMidway(world.runDeps(providers));
  await expect(runJob(deps, { jobId, runId: "run-1", resumes: 0 })).rejects.toThrow(RunError);
  return { book, jobId, providers };
}

const resumed = (jobId: string, resumes: number) =>
  changeJob(world.db, jobId, () => true, async (_tx, job) => void (job.progress.resumes = resumes));

describe("a run that is alive or ended a moment ago", () => {
  it("is left alone", async () => {
    const jobId = await started();
    expect(await sweep(world)).toEqual(NOTHING);
    for (const how of ["lost", "failed"] as const) {
      world.runs.looks.set("run-1", ended(how, ago(world, 2 * MINUTE - 1)));
      expect(await sweep(world)).toEqual(NOTHING);
    }
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "queued", runId: "run-1" });
  });

  it.each<[string, number | null]>([
    ["exactly two minutes ago", 2 * MINUTE],
    ["at a time nobody knows", null],
  ])("that ended %s is acted on", async (_, since) => {
    await started();
    world.runs.looks.set("run-1", ended("lost", since === null ? null : ago(world, since)));
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 1, failed: 0 });
  });
});

describe("a run that failed", () => {
  it("fails its job and gives the credits back", async () => {
    const book = await draftBook(world);
    const jobId = await start(book);
    world.runs.looks.set("run-1", ended("failed"));
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 0, failed: 1 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "failed", failureCode: "run_failed" });
    expect((await read(book)).state).toBe("failed");
    expect(refunds()).toEqual([{ type: "refund", chargedJobId: jobId }]);
    expect(await sweep(world)).toEqual({ looked: 0, restarted: 0, failed: 0 });
  });
});

describe("a run that was lost", () => {
  it("is followed by a new one that finishes the book and makes nothing twice", async () => {
    const { book, jobId, providers } = await halfMade();
    const before = providers.asked();
    const done = (await rowsOf(world, jobId)).job.progress.parts.filter((part) => part.state === "done");
    world.runs.looks.set("run-1", ended("lost"));
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 1, failed: 0 });

    const { job, stages } = await rowsOf(world, jobId);
    expect(job).toMatchObject({ state: "queued", runId: "run-2" });
    expect(job.progress.resumes).toBe(1);
    expect(job.progress.parts.filter((part) => part.state === "making")).toEqual([]);
    expect(stages.filter((stage) => stage.status === "running")).toEqual([]);
    expect(world.runs.started.at(-1)).toEqual({ task: "make-book", jobId, resumes: 1 });
    expect(await runIt(world, jobId, providers)).toEqual({ result: "stopped" });

    expect(await runIt(world, jobId, { ...providers, runId: "run-2", resumes: 1 })).toEqual({ result: "done" });
    for (const { kind, number } of done) {
      const part = number ? `${kind} ${number}` : kind;
      expect(providers.asked()[part], part).toBe(before[part]);
    }
    expect((await read(book)).state).toBe("in_review");
    expect(world.stored()).toEqual(filesOf(await read(book)));
    expect(refunds()).toEqual([]);
  });

  it("stays queued for a later sweep when no new one can be started", async () => {
    const jobId = await started();
    world.runs.looks.set("run-1", ended("lost"));
    world.runs.down = true;
    expect(await sweep(world)).toEqual(NOTHING);
    const { job } = await rowsOf(world, jobId);
    expect(job).toMatchObject({ state: "queued", runId: null });
    expect(job.progress.resumes).toBe(1);
  });

  it("is restarted a third time", async () => {
    const jobId = await started();
    await resumed(jobId, 2);
    world.runs.looks.set("run-1", ended("lost"));
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 1, failed: 0 });
    expect((await rowsOf(world, jobId)).job.progress.resumes).toBe(3);
  });

  it("fails its job after three restarts, and gives the credits back", async () => {
    const jobId = await started();
    await resumed(jobId, 3);
    world.runs.looks.set("run-1", ended("lost"));
    expect(await sweep(world)).toEqual({ looked: 1, restarted: 0, failed: 1 });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "failed", failureCode: "run_lost" });
    expect(world.runs.started).toHaveLength(1);
    expect(refunds()).toEqual([{ type: "refund", chargedJobId: jobId }]);
  });
});

describe("a rewrite whose words are saved and whose run is gone for good", () => {
  it.each([
    ["failed", 0],
    ["lost", 3],
  ] as const)("is done, and nothing comes back: %s", async (how, resumes) => {
    const { id: jobId } = await addJob(world, await wholeBook(world), {
      kind: "page_words",
      state: "running",
      runId: "run-1",
      progress: {
        parts: [{ ...newPart("words", 1), state: "done" }, newPart("voice", 1)],
        chargedJobId: randomUUID(),
        resumes,
      },
    });
    world.runs.looks.set("run-1", ended(how));
    await sweep(world);
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "done", failureCode: null, failureMessage: null });
    expect(refunds()).toEqual([]);
  });
});

describe("a job that moves on while the sweeper looks", () => {
  it.each<[string, "lost" | "failed", number]>([
    ["restarted", "lost", 0],
    ["failed as lost", "lost", 3],
    ["failed", "failed", 0],
  ])("is not %s", async (_, how, resumes) => {
    const jobId = await started();
    await resumed(jobId, resumes);
    world.runs.look = async () => {
      await world.db.update(jobs).set({ state: "running", runId: "run-9" }).where(eq(jobs.id, jobId));
      return ended(how);
    };
    expect(await sweep(world)).toEqual(NOTHING);
    const { job } = await rowsOf(world, jobId);
    expect(job).toMatchObject({ state: "running", runId: "run-9", failureCode: null });
    expect(job.progress.resumes).toBe(resumes);
    expect(world.runs.started).toHaveLength(1);
  });
});
