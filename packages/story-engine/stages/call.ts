import type { Db } from "@swistory/shared/db";
import { jobs } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { Book, FileRef, MethodInput, MethodName, MethodOutput } from "../contract";
import { ProviderError, recordedCall, type Adapter, type AdapterMethod } from "../providers";
import type { RunDeps } from "./deps";
import { failureOf, type FailureCode } from "./failures";
import { JobEnded, type JobRow, type Run } from "./job";

// A call to a provider from a job: proved to be this run's to make, recorded, and tried again in an outage.

/** This part cannot be made. `what` names our own step, never what the provider or the database said. */
export class PartFailed extends Error {
  override readonly name = "PartFailed";

  constructor(
    readonly state: "failed" | "blocked",
    readonly code: FailureCode,
    readonly what: string,
  ) {
    super(`${what}: ${code}`);
  }
}

/** `job` is as it was when the run claimed it. Its progress moves on: read it again inside `changeAsRun`. */
export type PartContext = { deps: RunDeps; run: Run; job: JobRow; stageId: string; signal?: AbortSignal };

/** What the work of a part came to: the files it stored, and the writes that save it. `save` answers the files no longer used. */
export type Made = { files: FileRef[]; save: (tx: Db, job: JobRow, book: Book) => Promise<FileRef[]> };

/** How long a call may take. A job calls no other capability. */
const MINUTES = { story: 5, picture: 3, rewrite: 2, faithfulness: 2, voice: 2, picture_check: 1 } as const;
type JobCapability = keyof typeof MINUTES;

/** What is waited before the second and the third try. */
const WAITS_MS = [2000, 8000];

export function stopIfAborted(signal: AbortSignal | undefined) {
  if (signal?.aborted) throw new JobEnded("The run was told to stop");
}

/** `recordedCall` asks only whether the job is running. An old run must not spend money on a job that is now another's. */
async function proveOwner({ deps, run }: PartContext) {
  const [job] = await deps.db
    .select({ state: jobs.state, runId: jobs.runId })
    .from(jobs)
    .where(eq(jobs.id, run.jobId));
  if (job?.state !== "running" || job.runId !== run.runId) throw new JobEnded("The job has ended or is another run's");
}

/** Postgres takes no null character in a text, and half a character in no JSON. */
function canBeStored(value: unknown): boolean {
  if (typeof value === "string") return !value.includes("\u0000") && !/\p{Surrogate}/u.test(value);
  return typeof value !== "object" || value === null || Object.values(value).every(canBeStored);
}

/**
 * The adapter with one method's answers held to what the database can store. Inside the recorded
 * call and not after it, since the call's own row holds the answer too.
 */
function storable<C extends JobCapability, M extends MethodName<C>>(adapter: Adapter<C>, method: M): Adapter<C> {
  const call: AdapterMethod<C, M> = async (input, context) => {
    const result = await (adapter[method] as AdapterMethod<C, M>)(input, context);
    if (canBeStored(result.output)) return result;
    throw new ProviderError("invalid_output", "The answer has text that cannot be stored");
  };
  return { ...adapter, [method]: call };
}

export async function callProvider<C extends JobCapability, M extends MethodName<C>>(
  ctx: PartContext,
  capability: C,
  method: M,
  input: MethodInput<C, M>,
): Promise<MethodOutput<C, M>> {
  const { deps, job, stageId, signal } = ctx;
  await proveOwner(ctx);
  stopIfAborted(signal);
  const { output } = await recordedCall(deps.db, {
    adapter: storable(deps.adapter(capability), method),
    method,
    input,
    context: { signal, timeoutMs: MINUTES[capability] * 60_000 },
    accountId: job.accountId,
    bookId: job.bookId,
    jobId: job.id,
    stageId,
  });
  return output;
}

/**
 * Only an outage is tried again. What is left of a provider's failure is a PartFailed; a job that
 * ended, a run told to stop, and our own errors go through.
 */
export async function withTries<T>(ctx: PartContext, what: string, work: () => Promise<T>): Promise<T> {
  for (let tried = 0; ; tried++) {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      // Whatever a call says once the run is stopped, it says because it was stopped.
      stopIfAborted(ctx.signal);
      if (error.code === "job_ended") throw error;
      const ms = WAITS_MS[tried];
      if (!error.retryable || ms === undefined) throw new PartFailed("failed", failureOf(error), what);
      await pause(ctx, ms);
    }
  }
}

async function pause({ deps, signal }: PartContext, ms: number) {
  try {
    await deps.wait(ms, signal);
  } catch (error) {
    stopIfAborted(signal);
    throw error;
  }
  stopIfAborted(signal);
}
