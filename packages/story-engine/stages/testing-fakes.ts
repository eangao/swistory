import type { PriceCode } from "@swistory/shared/db/prices";
import type { FileStore } from "@swistory/shared/storage";
import type { Capability } from "../contract";
import { ProviderError, resolveProvider, type Adapter, type CallContext, type ProviderErrorCode } from "../providers";
import { honestyDraft, sampleDraft } from "../sample/book";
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

/** A part as a test names it, for a book of six pages: `story`, `check`, `words 1`, `character 1`, `cover`, `page 1`, `voice 1`. */
type PartName = string;
export type FakeProviders = {
  /** Every call in the order it was sent. A picture's safety check is `safety`, with the picture's part. */
  calls: { part: PartName; safety: boolean; input: unknown }[];
  /** What goes wrong, by part, or by a kind for all of its parts. A test may change it as it goes. */
  fails: Record<PartName, ProviderErrorCode | "unsafe">;
  adapters: NonNullable<Overrides["adapters"]>;
  /** How often a part was asked for, its safety checks left out. */
  asked(): Record<PartName, number>;
};

const numberIn = (list: "pages" | "characters", matches: (each: never) => boolean): number => {
  const found = [sampleDraft, honestyDraft].map((draft) => (draft[list] as never[]).findIndex(matches));
  return Math.max(...found, 0) + 1;
};

/** The mocks are given one of the sample's stories, so an input tells which part it is for. */
const PART_NAMES: Record<string, (input: never) => PartName> = {
  writeStory: () => "story",
  check: ({ picture }: { picture?: { url: string } }) => {
    if (!picture) return "check";
    const page = /page-(\d+)/.exec(picture.url);
    if (page) return `page ${page[1]}`;
    return picture.url.includes("cover") ? "cover" : `character ${picture.url.includes("shepherd") ? 1 : 2}`;
  },
  rewritePage: ({ pageNumber }: { pageNumber: number }) => `words ${pageNumber}`,
  characterReference: ({ character }: { character: { name: string } }) =>
    `character ${numberIn("characters", ({ name }: { name: string }) => name === character.name)}`,
  coverArt: () => "cover",
  pagePicture: ({ scene }: { scene: string }) =>
    `page ${numberIn("pages", (page: { illustrationPrompt: string }) => page.illustrationPrompt === scene)}`,
  narrate: ({ text }: { text: string }) =>
    `voice ${numberIn("pages", (page: { text: string }) => page.text === text)}`,
};

/** The mocks, with each call written down. `before` runs first, for a test that holds a call or acts while it is out. */
export function fakeProviders(
  fails: FakeProviders["fails"] = {},
  before: (part: PartName, context: CallContext) => Promise<unknown> = async () => {},
): FakeProviders {
  const calls: FakeProviders["calls"] = [];
  type Method = (input: never, context: CallContext) => Promise<unknown>;
  const watch = (capability: Capability, name: string, method: Method): Method => async (input, context) => {
    const part = PART_NAMES[name]!(input);
    const safety = capability === "picture_check";
    calls.push({ part, safety, input });
    if (!safety) await before(part, context);
    const wrong = fails[part] ?? fails[part.split(" ")[0]!];
    if (wrong === "unsafe") {
      if (safety) return { output: { safe: false, reasons: ["frightening"] }, costUsd: 0, providerRequestId: null };
    } else if (wrong && !safety) {
      throw new ProviderError(wrong, "Hannah and the shepherd are out: https://example.com/?sig=1");
    }
    return method(input, context);
  };

  const used: Capability[] = ["story", "rewrite", "faithfulness", "picture", "picture_check", "voice"];
  const adapters = Object.fromEntries(
    used.map((capability) => {
      const methods = Object.entries(resolveProvider(capability, {})).filter(([, value]) => typeof value === "function");
      return [capability, Object.fromEntries(methods.map(([name, value]) => [name, watch(capability, name, value as unknown as Method)]))];
    }),
  ) as FakeProviders["adapters"];

  const asked = () => {
    const counts: Record<PartName, number> = {};
    for (const { part, safety } of calls) if (!safety) counts[part] = (counts[part] ?? 0) + 1;
    return counts;
  };
  return { calls, fails, adapters, asked };
}

/** Something to wait for that a test lets go. */
export function gate(): { opened: Promise<void>; open: () => void } {
  let open = () => {};
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { opened, open };
}
