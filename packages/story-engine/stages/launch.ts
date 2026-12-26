import { jobs } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { JobDeps, Runs, StartDeps } from "./deps";
import { codeOf } from "./failures";
import { changeJob, isOpen, JobEnded, readJob, taskOf } from "./job";

/**
 * Starts the run of a job that has none. Never throws: a job whose run could not be started stays
 * `queued`, and the sweeper starts it. True only when the run started here is now the job's.
 */
export async function launchJob(deps: StartDeps, jobId: string): Promise<boolean> {
  const { db, runs, log } = deps;
  if (!runs) return false;
  try {
    const job = await readJob(db, jobId);
    if (!job || !isOpen(job.state) || job.runId) return false;
    const { resumes } = job.progress;
    const runId = await runs.start({ task: taskOf(job.kind), jobId, resumes });
    if (await saveRun(deps, { jobId, runId, resumes })) return true;
    await stopRun({ runs, log }, jobId, runId);
  } catch (error) {
    log("start_failed", { jobId, code: codeOf(error) });
  }
  return false;
}

/** False when the job ended or went to another run while this one was being started. */
async function saveRun({ db }: JobDeps, run: { jobId: string; runId: string; resumes: number }): Promise<boolean> {
  const { jobId, runId, resumes } = run;
  try {
    await changeJob(
      db,
      jobId,
      (job) => isOpen(job.state) && job.progress.resumes === resumes && !job.runId,
      (tx) => tx.update(jobs).set({ runId }).where(eq(jobs.id, jobId)),
    );
    return true;
  } catch (error) {
    if (!(error instanceof JobEnded)) throw error;
    // The run may have claimed the job itself by now, or even have finished it.
    return (await readJob(db, jobId))?.runId === runId;
  }
}

/** Best effort: the database already says that the job is not this run's, so the run writes nothing more. */
export async function stopRun(
  { runs, log }: { runs: Runs; log: JobDeps["log"] },
  jobId: string,
  runId: string,
): Promise<void> {
  try {
    await runs.cancel(runId);
  } catch (error) {
    log("cancel_failed", { jobId, runId, code: codeOf(error) });
  }
}
