import { jobs } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import { cancelMaking } from "./cancel";
import { claimJob } from "./job";
import { launchJob } from "./launch";
import { startBook } from "./start";
import { draftBook, jobIdOf, openWorld, rowsOf } from "./testing";

// What launchJob answers: whether the run it started is now the job's.

const world = openWorld();

/** A new job whose run could not be started. */
async function unstarted() {
  const book = await draftBook(world);
  const asked = { accountId: world.accountId, bookId: book.id };
  world.runs.down = true;
  const jobId = await jobIdOf(startBook(world.deps, asked));
  world.runs.down = false;
  return { asked, jobId };
}

/** Does `meanwhile` while the start is out. */
function during(meanwhile: (jobId: string) => Promise<unknown>) {
  const start = world.runs.start;
  world.runs.start = async (input) => {
    const runId = await start(input);
    await meanwhile(input.jobId);
    return runId;
  };
}

it("is true when the run is saved on the job", async () => {
  const { jobId } = await unstarted();
  expect(await launchJob(world.deps, jobId)).toBe(true);
  expect((await rowsOf(world, jobId)).job.runId).toBe("run-1");
});

it("is true when that run claimed the job before its id was saved", async () => {
  const { jobId } = await unstarted();
  during((id) => claimJob(world.deps, { jobId: id, runId: "run-1", resumes: 0 }));
  expect(await launchJob(world.deps, jobId)).toBe(true);
  expect(world.runs.cancelled).toEqual([]);
});

describe("is false", () => {
  it("when background runs are not switched on", async () => {
    const { jobId } = await unstarted();
    expect(await launchJob({ ...world.deps, runs: null }, jobId)).toBe(false);
  });

  it("for a job that is gone, has ended, or has a run already", async () => {
    expect(await launchJob(world.deps, crypto.randomUUID())).toBe(false);
    const [over, taken] = [await unstarted(), await unstarted()];
    await world.db.update(jobs).set({ state: "cancelled" }).where(eq(jobs.id, over.jobId));
    await world.db.update(jobs).set({ runId: "run-9" }).where(eq(jobs.id, taken.jobId));
    expect(await launchJob(world.deps, over.jobId)).toBe(false);
    expect(await launchJob(world.deps, taken.jobId)).toBe(false);
    expect(world.runs.started).toEqual([]);
  });

  it("when the run could not be started", async () => {
    const { jobId } = await unstarted();
    world.runs.down = true;
    expect(await launchJob(world.deps, jobId)).toBe(false);
  });

  it("when the job was cancelled meanwhile, and the run is stopped", async () => {
    const { asked, jobId } = await unstarted();
    during(() => cancelMaking(world.deps, asked));
    expect(await launchJob(world.deps, jobId)).toBe(false);
    expect(world.runs.cancelled).toEqual(["run-1"]);
  });

  it("when another run claimed the job meanwhile, and this one is stopped", async () => {
    const { jobId } = await unstarted();
    during((id) => claimJob(world.deps, { jobId: id, runId: "run-9", resumes: 0 }));
    expect(await launchJob(world.deps, jobId)).toBe(false);
    expect(world.runs.cancelled).toEqual(["run-1"]);
  });
});
