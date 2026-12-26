import type { Db } from "@swistory/shared/db";
import type { PriceCode } from "@swistory/shared/db/prices";
import type { FileStore } from "@swistory/shared/storage";
import type { Capability } from "../contract";
import type { Adapter } from "../providers";

// What the stages are given instead of reaching for it: the app plugs in the real ones, a test its own.

/** Both run inside the job's own transaction, with the account already locked. */
export type Credits = {
  charge(
    tx: Db,
    input: { accountId: string; bookId: string; jobId: string; priceCode: PriceCode },
  ): Promise<"ok" | "not_enough_credits">;
  /** Gives back what that job was charged. */
  refund(tx: Db, input: { chargedJobId: string }): Promise<void>;
};

/** Until roadmap item 13 moves credits: every charge is fine, and a refund does nothing. */
export const noCredits: Credits = {
  charge: async () => "ok",
  refund: async () => {},
};

export type TaskName = "make-book" | "make-part";

/** `lost`: the run stopped without our code failing, so another may carry on. `failed`: our code failed or ran out of time. */
export type RunLook = { state: "alive" } | { state: "ended"; how: "lost" | "failed"; endedAt: Date | null };

/** The background runs. */
export type Runs = {
  /** Answers the run's id. The same jobId and resumes again start nothing: they answer the first run's id. */
  start(input: { task: TaskName; jobId: string; resumes: number }): Promise<string>;
  cancel(runId: string): Promise<void>;
  look(runId: string): Promise<RunLook>;
};

/** Ids, codes, counts, and times only: never the words of a book, an address, or another's error message. */
export type Log = (event: string, fields: Record<string, string | number | boolean | null>) => void;

export type JobDeps = { db: Db; credits: Credits; log: Log; now: () => Date };
/** `runs` is null when background runs are not switched on. */
export type StartDeps = JobDeps & { runs: Runs | null };
/** What making the parts of a job needs. */
export type RunDeps = JobDeps & {
  files: FileStore;
  adapter: <C extends Capability>(capability: C) => Adapter<C>;
  /** Must end at once when the signal is aborted, by returning or by throwing. */
  wait: (ms: number, signal?: AbortSignal) => Promise<void>;
};
