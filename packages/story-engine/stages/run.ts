import { ProviderError } from "../providers";
import { getBook } from "../store";
import { stopIfAborted, type PartContext } from "./call";
import type { RunDeps } from "./deps";
import { endJob, type Outcome } from "./end";
import { codeOf, type FailureCode } from "./failures";
import { claimJob, closeStage, JobEnded, openStage, readJob, type JobRow, type Run } from "./job";
import { makePart } from "./make-part";
import { judge, PHASES, phaseOf, type Phase } from "./parts";
import type { Part } from "./progress";

// The runner: works through a job's parts, and can be started again at any point.

export type RunResult = { result: "done" | "failed" | "stopped" };

/** How many parts of a phase are made at once. The rest are made one by one. */
const AT_ONCE: Partial<Record<Phase, number>> = { pictures: 3, voice: 3 };
/** Nothing after a part of these can be made without it. */
const NEEDS_EVERY_PART: readonly Phase[] = ["story", "characters"];

/**
 * Makes what the job has left to make, and ends it. `stopped`: the job is gone, has ended, or is
 * another run's, or this run was told to stop; the job is left as it is. Throws only a RunError,
 * and then the job stays open for the next try.
 */
export async function runJob(deps: RunDeps, run: Run, signal?: AbortSignal): Promise<RunResult> {
  try {
    const job = await claimJob(deps, run);
    if (!job) return { result: "stopped" };
    let outcome: Outcome = { state: "done" };
    for (const phase of PHASES) {
      const failure = await workThrough({ deps, run, job, signal }, phase);
      if (!failure) continue;
      outcome = failure;
      break;
    }
    const { ended } = await endJob(deps, run.jobId, outcome, run);
    return { result: ended ? outcome.state : "stopped" };
  } catch (error) {
    if (isStop(error)) return { result: "stopped" };
    deps.log("run_error", { jobId: run.jobId, runId: run.runId, code: codeOf(error) });
    throw new RunError(error);
  }
}

type Failure = { state: "failed"; code: FailureCode; message: string };

/**
 * One phase. Answers how the job fails, or null to go on. It is judged also when nothing is left to
 * make: a run before this one may have been lost between a part's mark and the job's ending.
 */
async function workThrough(ctx: Omit<PartContext, "stageId">, phase: Phase): Promise<Failure | null> {
  const { deps, run, signal } = ctx;
  // Afresh for every phase: saving the story adds the parts that follow it.
  const job = await jobNow(ctx);
  const waiting = job.progress.parts.filter((part) => phaseOf(part) === phase && part.state === "waiting");
  const hasFailed = NEEDS_EVERY_PART.includes(phase) && judge(phase, job, 0) !== null;
  if (waiting.length === 0 || hasFailed) return judged(ctx, phase, job);

  stopIfAborted(signal);
  const stageId = await openStage(deps.db, run, phase);
  const output = await makeParts({ ...ctx, stageId }, phase, waiting);
  const after = await jobNow(ctx);
  const failure = await judged(ctx, phase, after);
  if (failure || output.made === 0) {
    // A job goes on without its cover or its voices, but the stage says why there are none.
    const code = failure?.code ?? after.progress.parts.find((part) => phaseOf(part) === phase && part.code)?.code;
    await closeStage(deps.db, run, stageId, { status: "failed", output, code: code ?? null });
  } else {
    await closeStage(deps.db, run, stageId, { status: "done", output, code: null });
  }
  return failure;
}

async function jobNow({ deps, run }: Pick<PartContext, "deps" | "run">): Promise<JobRow> {
  const job = await readJob(deps.db, run.jobId);
  if (!job) throw new JobEnded("The job is gone");
  return job;
}

async function judged({ deps }: Pick<PartContext, "deps">, phase: Phase, job: JobRow): Promise<Failure | null> {
  // Only the pages' phase asks how many pictures there are.
  const book = phase === "pictures" ? await getBook(deps.db, job.bookId) : null;
  const readyPages = book?.pages.filter((page) => page.pictureState === "ready").length ?? 0;
  const code = judge(phase, job, readyPages);
  if (!code) return null;
  // The part may be of another phase: a missing pictures job counts its cover with the pages.
  const { parts } = job.progress;
  const part = [...parts.filter((each) => phaseOf(each) === phase), ...parts].find((each) => each.code === code);
  const name = part?.number ? `${part.kind} ${part.number}` : part?.kind;
  return { state: "failed", code, message: [phase, name, code].filter(Boolean).join(": ") };
}

type Output = { made: number; failed: number; blocked: number };

/**
 * Makes the parts, some side by side. When one throws, the others are told to stop, and all are
 * waited for, so nothing of this run goes on after it. Our own error is thrown before the
 * JobEnded of a part that was only told to stop.
 */
async function makeParts(ctx: PartContext, phase: Phase, parts: Part[]): Promise<Output> {
  const stop = new AbortController();
  const signal = ctx.signal ? AbortSignal.any([ctx.signal, stop.signal]) : stop.signal;
  const left = [...parts];
  const results: Awaited<ReturnType<typeof makePart>>[] = [];
  const errors: unknown[] = [];

  const work = async () => {
    for (let part = left.shift(); part; part = left.shift()) {
      stopIfAborted(signal);
      const result = await makePart({ ...ctx, signal }, part);
      results.push(result);
      if (result !== "done" && NEEDS_EVERY_PART.includes(phase)) return;
    }
  };
  const workers = Array.from({ length: AT_ONCE[phase] ?? 1 }, () =>
    work().catch((error: unknown) => {
      errors.push(error);
      stop.abort();
    }),
  );
  await Promise.all(workers);
  if (errors.length > 0) throw errors.find((error) => !isStop(error)) ?? errors[0];

  const count = (result: (typeof results)[number]) => results.filter((each) => each === result).length;
  return { made: count("done"), failed: count("failed"), blocked: count("blocked") };
}

const isStop = (error: unknown): boolean =>
  error instanceof JobEnded || (error instanceof ProviderError && error.code === "job_ended");

/**
 * What a run throws to Trigger.dev, which keeps it. The first error's message and cause may quote
 * the words of a book, so only its class, its code, and where it came from are left.
 */
export class RunError extends Error {
  override readonly name = "RunError";

  constructor(error: unknown) {
    super(`${error instanceof Object ? error.constructor.name : "unknown"} ${codeOf(error)}`);
    this.stack = [`${this.name}: ${this.message}`, ...framesOf(error)].join("\n");
  }
}

/**
 * The frames of an error's stack. A stack starts with the message, and a line of that may look like
 * a frame. So the message is cut off first; when it is not there as it is now, it was changed since,
 * the stack still holds the old one, and nothing of it is kept.
 */
function framesOf(error: unknown): string[] {
  if (!(error instanceof Error) || typeof error.stack !== "string") return [];
  const { stack, message } = error;
  const afterClass = stack.replace(/^[^\n:]*(?:: )?/, "");
  if (!afterClass.startsWith(`${message}\n`)) return [];
  return afterClass
    .slice(message.length + 1)
    .split("\n")
    .filter((line) => /^\s+at /.test(line));
}
