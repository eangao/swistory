import type { Db } from "@swistory/shared/db";
import { accounts, jobs } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import { getBook, setBookState } from "../store";
import type { JobDeps } from "./deps";
import type { FailureCode } from "./failures";
import { changeJob, isOpen, JobEnded, readJob, restJob, type JobRow, type Run } from "./job";

// The one way a job ends. Only the first caller wins.

/** `message` is for us: ids, codes, and names of our own steps, never another's error message. */
export type Outcome =
  | { state: "done" }
  | { state: "cancelled" }
  | { state: "failed"; code: FailureCode; message: string };
/** `runId` is the run the job had, for a cancel to stop. */
export type Ending = { ended: false } | { ended: true; refunded: boolean; runId: string | null };

/** With a `run`, only while the job is still that run's, or not claimed yet. */
export async function endJob(deps: JobDeps, jobId: string, outcome: Outcome, run?: Run): Promise<Ending> {
  const found = await readJob(deps.db, jobId);
  if (!found) return { ended: false };
  const mayEnd = (job: JobRow) =>
    isOpen(job.state) &&
    (!run || (job.progress.resumes === run.resumes && (job.runId === null || job.runId === run.runId)));
  try {
    return await deps.db.transaction(async (tx) => {
      // The account first, as a refund changes it.
      await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, found.accountId)).for("no key update");
      return changeJob(tx, jobId, mayEnd, async (inner, job) => ({
        ended: true as const,
        ...(await endJobIn(inner, deps, job, outcome)),
        runId: job.runId,
      }));
    });
  } catch (error) {
    if (error instanceof JobEnded) return { ended: false };
    throw error;
  }
}

/** New words that are saved are what a rewrite is for: whatever stops it after that, it is done, and is paid for. */
const isRewritten = ({ kind, progress }: JobRow): boolean =>
  kind === "page_words" && progress.parts.some((part) => part.kind === "words" && part.state === "done");

/** The ending itself, for a caller that already holds the locks on the account, the book, and the job. */
export async function endJobIn(
  tx: Db,
  { credits, now }: Pick<JobDeps, "credits" | "now">,
  job: JobRow,
  asked: Outcome,
): Promise<{ refunded: boolean }> {
  const at = now();
  const outcome: Outcome = asked.state === "failed" && isRewritten(job) ? { state: "done" } : asked;
  const failure = outcome.state === "failed" ? outcome : null;
  await restJob(tx, job, { status: failure ? "failed" : "skipped", code: failure?.code ?? outcome.state }, at);
  await tx
    .update(jobs)
    .set({
      state: outcome.state,
      failureCode: failure?.code ?? null,
      failureMessage: failure?.message ?? null,
      finishedAt: at,
      progress: job.progress,
    })
    .where(eq(jobs.id, job.id));

  if (job.kind === "book" && job.progress.mode === "whole") await moveBook(tx, job.bookId, outcome);

  const { chargedJobId, picturesStarted } = job.progress;
  const givesBack = failure !== null || (outcome.state === "cancelled" && !picturesStarted);
  if (!chargedJobId || !givesBack) return { refunded: false };
  await credits.refund(tx, { chargedJobId });
  return { refunded: true };
}

async function moveBook(tx: Db, bookId: string, outcome: Outcome) {
  if (outcome.state !== "done") return setBookState(tx, bookId, "failed");
  await setBookState(tx, bookId, "in_review");
  // The grown-up may have approved every part while the book was being made.
  const book = await getBook(tx, bookId);
  if (book?.cover.approved && book.pages.every((page) => page.approved)) await setBookState(tx, bookId, "approved");
}

/** For the task's failure hook, after its last try. */
export async function failRun(deps: JobDeps, run: Run): Promise<void> {
  const outcome: Outcome = { state: "failed", code: "run_failed", message: "The run threw on its last try" };
  await endJob(deps, run.jobId, outcome, run);
}
