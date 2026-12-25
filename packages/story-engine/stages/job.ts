import type { Db } from "@swistory/shared/db";
import { jobs, jobStages, providerCalls } from "@swistory/shared/db/schema";
import type { JobKind, JobState, StageKind } from "@swistory/shared/db/values";
import { and, desc, eq, inArray, max } from "drizzle-orm";
import { z } from "zod";
import type { Book } from "../contract";
import { getBook, lockBook, restPictures } from "../store";
import type { JobDeps, TaskName } from "./deps";
import type { FailureCode } from "./failures";
import { readProgress, type PartKind, type Progress } from "./progress";

// A job's rows. Every change locks the book and then the job, and asks whether it may still be made.

type Row = typeof jobs.$inferSelect;
export type JobRow = Omit<Row, "progress"> & { progress: Progress };
/** A background run as it was started: the job's count of resumes tells an old run from a new one. */
export type Run = { jobId: string; runId: string; resumes: number };

/** The job is gone, has ended, or is another run's. The run stops and writes nothing more. */
export class JobEnded extends Error {
  override readonly name = "JobEnded";
}

export const isOpen = (state: JobState): boolean => state === "queued" || state === "running";

export const taskOf = (kind: JobKind): TaskName =>
  kind === "book" || kind === "characters" ? "make-book" : "make-part";

const toJob = (row: Row): JobRow => ({ ...row, progress: readProgress(row.progress) });

export async function readJob(db: Db, jobId: string): Promise<JobRow | null> {
  const [row] = await db.select().from(jobs).where(eq(jobs.id, jobId));
  return row ? toJob(row) : null;
}

/** The newest first. */
export async function bookJobs(db: Db, bookId: string): Promise<JobRow[]> {
  const rows = await db.select().from(jobs).where(eq(jobs.bookId, bookId)).orderBy(desc(jobs.createdAt), desc(jobs.id));
  return rows.map(toJob);
}

/**
 * A book and all its jobs, the newest first, for a screen of its owner. Null when it is not this
 * account's. The jobs are read before the book, so what is made in between is never missed.
 */
export async function readBookAndJobs(
  db: Db,
  { accountId, bookId }: { accountId: string; bookId: string },
): Promise<{ book: Book; jobs: JobRow[] } | null> {
  // Postgres throws on an id that is not one; it names nothing.
  if (![accountId, bookId].every((id) => z.uuid().safeParse(id).success)) return null;
  const found = await bookJobs(db, bookId);
  const book = await getBook(db, bookId, { ownerId: accountId });
  return book && { book, jobs: found };
}

type Work<T> = (tx: Db, job: JobRow, book: Book) => Promise<T>;

/**
 * One change to a job and its book, in one transaction with both locked. `work` may change
 * `job.progress`, which is saved after it. Throws JobEnded when either is gone or `allow` says no.
 */
export async function changeJob<T>(
  db: Db,
  jobId: string,
  allow: (job: JobRow) => boolean,
  work: Work<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const [found] = await tx.select({ bookId: jobs.bookId }).from(jobs).where(eq(jobs.id, jobId));
    const book = found ? await lockBook(tx, found.bookId) : null;
    if (!book) throw new JobEnded("The job or its book is gone");
    const [row] = await tx.select().from(jobs).where(eq(jobs.id, jobId)).for("update");
    const job = row && toJob(row);
    if (!job || !allow(job)) throw new JobEnded("The job has ended or is another run's");

    const result = await work(tx, job, book);
    await tx.update(jobs).set({ progress: job.progress }).where(eq(jobs.id, jobId));
    return result;
  });
}

/** The same for the run that owns the job, and no other. */
export const changeAsRun = <T>(db: Db, run: Run, work: Work<T>): Promise<T> =>
  changeJob(db, run.jobId, (job) => job.state === "running" && job.runId === run.runId, work);

/**
 * Makes the job this run's. Null when it is gone, has ended, or was given to a newer run since.
 * What an earlier attempt left half made is put back.
 */
export async function claimJob({ db, now }: JobDeps, run: Run): Promise<JobRow | null> {
  const mayClaim = (job: JobRow) => isOpen(job.state) && job.progress.resumes === run.resumes;
  try {
    return await changeJob(db, run.jobId, mayClaim, async (tx, job) => {
      await restJob(tx, job, { status: "failed", code: "run_lost" }, now());
      const [row] = await tx
        .update(jobs)
        .set({ state: "running", runId: run.runId, startedAt: job.startedAt ?? now(), progress: job.progress })
        .where(eq(jobs.id, job.id))
        .returning();
      return toJob(row!);
    });
  } catch (error) {
    if (error instanceof JobEnded) return null;
    throw error;
  }
}

/**
 * Puts back what was half made and closes the job's open rows, with the locks already held.
 * `job.progress` is changed in memory only: the caller saves it, as `changeJob` does.
 */
export async function restJob(
  tx: Db,
  job: JobRow,
  { status, code }: { status: "failed" | "skipped"; code: string },
  now: Date,
): Promise<void> {
  const making = job.progress.parts.filter((part) => part.state === "making");
  for (const part of making) part.state = "waiting";
  const numbers = (kind: PartKind) => making.flatMap((part) => (part.kind === kind && part.number ? [part.number] : []));
  await restPictures(tx, job.bookId, {
    characters: numbers("character"),
    cover: making.some((part) => part.kind === "cover"),
    pages: numbers("page"),
  });

  await tx
    .update(jobStages)
    .set({ status, failureCode: code, finishedAt: now })
    .where(and(eq(jobStages.jobId, job.id), inArray(jobStages.status, ["pending", "running"])));
  await tx
    .update(providerCalls)
    .set({ status: "failed", errorCode: "job_ended", finishedAt: now })
    .where(and(eq(providerCalls.jobId, job.id), eq(providerCalls.status, "running")));
}

/** Opens the next attempt of a stage and answers its id. */
export const openStage = (db: Db, run: Run, kind: StageKind): Promise<string> =>
  changeAsRun(db, run, async (tx, job) => {
    const [last] = await tx
      .select({ attempt: max(jobStages.attempt) })
      .from(jobStages)
      .where(and(eq(jobStages.jobId, job.id), eq(jobStages.kind, kind)));
    const [stage] = await tx
      .insert(jobStages)
      .values({ jobId: job.id, kind, attempt: (last?.attempt ?? 0) + 1, status: "running", startedAt: new Date() })
      .returning({ id: jobStages.id });
    return stage!.id;
  });

export const closeStage = (
  db: Db,
  run: Run,
  stageId: string,
  result: {
    status: "done" | "failed";
    output: { made: number; failed: number; blocked: number };
    code: FailureCode | null;
  },
): Promise<void> =>
  changeAsRun(db, run, async (tx, job) => {
    const { status, output, code } = result;
    await tx
      .update(jobStages)
      .set({ status, output, failureCode: code, finishedAt: new Date() })
      .where(and(eq(jobStages.id, stageId), eq(jobStages.jobId, job.id), eq(jobStages.status, "running")));
  });
