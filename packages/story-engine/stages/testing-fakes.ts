import type { PriceCode } from "@swistory/shared/db/prices";
import type { FileStore } from "@swistory/shared/storage";
import type { Capability } from "../contract";
import { resolveProvider, type Adapter } from "../providers";
import type { Credits, JobDeps, RunDeps, RunLook, Runs, TaskName } from "./deps";

// For tests only: what the stages are given, faked. A test opens a world from ./testing instead.

type CreditCall =
  | { type: "charge"; jobId: string; priceCode: PriceCode }
  | { type: "refund"; chargedJobId: string };
export type FakeCredits = Credits & { calls: CreditCall[]; enough: boolean };
export type FakeRuns = Runs & {
  /** Each pair of jobId and resumes once; the first is `run-1`. */
  started: { task: TaskName; jobId: string; resumes: number }[];
  cancelled: string[];
  /** A run that is not in here is alive. */
  looks: Map<string, RunLook>;
  down: boolean;
};

export function fakeCredits(): FakeCredits {
  const credits: FakeCredits = {
    calls: [],
    enough: true,
    async charge(_tx, { jobId, priceCode }) {
      credits.calls.push({ type: "charge", jobId, priceCode });
      return credits.enough ? "ok" : "not_enough_credits";
    },
    async refund(_tx, { chargedJobId }) {
      credits.calls.push({ type: "refund", chargedJobId });
    },
  };
  return credits;
}

export function fakeRuns(): FakeRuns {
  const runs: FakeRuns = {
    started: [],
    cancelled: [],
    looks: new Map(),
    down: false,
    async start(input) {
      if (runs.down) throw new Error("The background runs cannot be reached");
      const same = runs.started.findIndex((run) => run.jobId === input.jobId && run.resumes === input.resumes);
      return `run-${same === -1 ? runs.started.push(input) : same + 1}`;
    },
    async cancel(runId) {
      if (runs.down) throw new Error("The background runs cannot be reached");
      runs.cancelled.push(runId);
    },
    async look(runId) {
      return runs.looks.get(runId) ?? { state: "alive" };
    },
  };
  return runs;
}

export type Overrides = {
  adapters?: { [C in Capability]?: Partial<Adapter<C>> };
  files?: Partial<FileStore>;
};

/** The mock adapters and the test's files, with single methods replaced. A wait is written down and over at once. */
export function fakeRunDeps(deps: JobDeps, files: FileStore, waits: number[], overrides: Overrides = {}): RunDeps {
  return {
    ...deps,
    files: { ...files, ...overrides.files },
    adapter: <C extends Capability>(capability: C): Adapter<C> => ({
      ...resolveProvider(capability, {}),
      ...overrides.adapters?.[capability],
    }),
    wait: async (ms) => {
      waits.push(ms);
    },
  };
}
