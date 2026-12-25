import { setTimeout } from "node:timers/promises";
import { getDb } from "@swistory/shared/db";
import { providerEnv } from "@swistory/shared/env";
import { resolveProvider } from "@swistory/story-engine/providers";
import { getBookFiles } from "@swistory/story-engine/sample";
import { noCredits, RunError, type Log, type RunDeps, type Runs } from "@swistory/story-engine/stages";
import { logger } from "@trigger.dev/sdk";
import { isTrouble, triggerRuns } from "./runs";

// What the worker plugs into the stages. The tasks beside this file hold nothing else.

/** A log line that cannot be written must not end a run. */
const log: Log = (event, fields) => {
  try {
    if (isTrouble(event)) logger.error(event, fields);
    else logger.info(event, fields);
  } catch {
    // There is nowhere left to say it.
  }
};

export const workerDeps = (): RunDeps & { runs: Runs } => ({
  db: getDb(),
  // Nothing on the worker opens a sample file by its address.
  files: getBookFiles({ urlForSample: (key) => `mock:${key}` }),
  adapter: (capability) => resolveProvider(capability, providerEnv()),
  credits: noCredits,
  runs: triggerRuns,
  // Throws at once when the signal aborts.
  wait: (ms, signal) => setTimeout(ms, undefined, { signal }),
  log,
  now: () => new Date(),
});

/**
 * Does a task's work. Trigger.dev keeps what a task throws, and a database error quotes the words
 * of a book, so only a RunError leaves here. The deps are made first: their error is our own, and
 * names a missing env value.
 */
export async function onWorker<T>(work: (deps: ReturnType<typeof workerDeps>) => Promise<T>): Promise<T> {
  const deps = workerDeps();
  try {
    return await work(deps);
  } catch (error) {
    throw error instanceof RunError ? error : new RunError(error);
  }
}

/**
 * For a task's `onCancel`. Once that is over the process is killed, so it waits for the run, which
 * the signal has told to stop: a file it has just stored and may no longer save is removed first.
 * Trigger.dev waits 30 seconds at most.
 */
export async function untilSettled({ runPromise }: { runPromise: Promise<unknown> }): Promise<void> {
  await Promise.allSettled([runPromise]);
}
