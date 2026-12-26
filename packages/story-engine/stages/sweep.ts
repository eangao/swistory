import { jobs } from "@swistory/shared/db/schema";
import { asc, eq, inArray } from "drizzle-orm";
import type { JobDeps, Runs } from "./deps";
import { endJob } from "./end";
import { codeOf, type FailureCode } from "./failures";
import { changeJob, isOpen, JobEnded, readJob, restJob, type JobRow } from "./job";
import { launchJob } from "./launch";

// Finds the jobs whose run is lost. No task code has to have run for this to work: the database is the truth.

/** How long a job may be without a run, and how long an ended run is left to end its job itself. */
const GRACE_MS = 2 * 60_000;
/** How long a job waits for a run that cannot be started. */
const GIVE_UP_MS = 24 * 60 * 60_000;
const MAX_RESUMES = 3;

type SweepDeps = JobDeps & { runs: Runs };
type Swept = "left" | "restarted" | "failed";

/**
 * Looks at every open job, one at a time, with no lock held while the background runs are asked.
 * `restarted` counts only the jobs this sweep gave a run, `failed` the jobs it ended. A job left alone,
 * or one whose run could not be started, is in neither.
 */
export async function sweepJobs(deps: SweepDeps): Promise<{ looked: number; restarted: number; failed: number }> {
  const open = await deps.db
    .select({ id: jobs.id })
    .from(jobs)
    .where(inArray(jobs.state, ["queued", "running"]))
    .orderBy(asc(jobs.updatedAt));
  const count = { left: 0, restarted: 0, failed: 0 };
  for (const { id } of open) {
    try {
      // Read now, not with the list: the jobs before this one took time.
      const job = await readJob(deps.db, id);
      if (!job || !isOpen(job.state)) continue;
      count[job.runId ? await lookAt(deps, job, job.runId) : await start(deps, job)] += 1;
    } catch (error) {
      deps.log("sweep_failed", { jobId: id, code: codeOf(error) });
    }
  }
  return { looked: open.length, restarted: count.restarted, failed: count.failed };
}

const ageOf = ({ now }: SweepDeps, at: Date): number => now().getTime() - at.getTime();

/** A job with no run: its start failed, or has not happened yet. */
async function start(deps: SweepDeps, job: JobRow): Promise<Swept> {
  if (ageOf(deps, job.updatedAt) < GRACE_MS) return "left";
  if (await launchJob(deps, job.id)) return "restarted";
  if (ageOf(deps, job.createdAt) < GIVE_UP_MS) return "left";
  // No run claims with an empty id, so a job that was claimed meanwhile is left alone.
  const ended = await end(deps, job, "", "run_lost", "No run could be started for 24 hours");
  return ended ? "failed" : "left";
}

/** A job with a run: only an ended run that did not end the job is acted on. */
async function lookAt(deps: SweepDeps, job: JobRow, runId: string): Promise<Swept> {
  const look = await deps.runs.look(runId);
  if (look.state === "alive") return "left";
  if (look.endedAt && ageOf(deps, look.endedAt) < GRACE_MS) return "left";

  if (look.how === "failed") {
    return (await end(deps, job, runId, "run_failed", "The run failed or ran out of time")) ? "failed" : "left";
  }
  if (job.progress.resumes >= MAX_RESUMES) {
    return (await end(deps, job, runId, "run_lost", "The run was lost after the last restart")) ? "failed" : "left";
  }
  if (!(await putBack(deps, job, runId))) return "left";
  return (await launchJob(deps, job.id)) ? "restarted" : "left";
}

/** Ends the job only while it is as the sweeper saw it. */
async function end(deps: SweepDeps, job: JobRow, runId: string, code: FailureCode, message: string): Promise<boolean> {
  const run = { jobId: job.id, runId, resumes: job.progress.resumes };
  return (await endJob(deps, job.id, { state: "failed", code, message }, run)).ended;
}

/** Makes the job wait for a new run, which carries on from the parts not yet done. */
async function putBack({ db, now }: SweepDeps, seen: JobRow, runId: string): Promise<boolean> {
  const isAsSeen = (job: JobRow) =>
    isOpen(job.state) && job.runId === runId && job.progress.resumes === seen.progress.resumes;
  try {
    await changeJob(db, seen.id, isAsSeen, async (tx, job) => {
      await restJob(tx, job, { status: "failed", code: "run_lost" }, now());
      job.progress.resumes += 1;
      await tx.update(jobs).set({ state: "queued", runId: null }).where(eq(jobs.id, job.id));
    });
    return true;
  } catch (error) {
    if (error instanceof JobEnded) return false;
    throw error;
  }
}
