import { RunError } from "@swistory/story-engine/stages";
import { makeBookTask } from "./make-book";
import { makePartTask } from "./make-part";
import { triggerRuns } from "./runs";
import { sweepJobsTask } from "./sweep-jobs";

const runJob = vi.fn();
const failRun = vi.fn();
const sweepJobs = vi.fn();
const db = { name: "the database" };

// `task()` answers the object it was given, so a test can read and call it.
vi.mock("@trigger.dev/sdk", () => {
  const task = (options: unknown) => options;
  return { task, schedules: { task }, logger: {} };
});
vi.mock("@swistory/shared/db", () => ({ getDb: () => db }));
vi.mock("@swistory/story-engine/stages", async (original) => ({
  ...(await original<typeof import("@swistory/story-engine/stages")>()),
  runJob: (...args: unknown[]) => runJob(...args),
  failRun: (...args: unknown[]) => failRun(...args),
  sweepJobs: (...args: unknown[]) => sweepJobs(...args),
}));

type Params = { ctx: { run: { id: string } }; signal: AbortSignal };
type Given = Record<string, unknown> & {
  run: (payload: unknown, params: Params) => Promise<unknown>;
  onFailure: (params: Params & { payload: unknown; error: unknown }) => Promise<unknown>;
  onCancel: (params: Params & { payload: unknown; runPromise: Promise<unknown> }) => Promise<unknown>;
};
const given = (task: unknown) => task as Given;

const jobId = "3f0c8f5e-6a0e-4d7e-9a51-0d9a7f6b1c22";
const payload = { jobId, resumes: 2 };
const run = { ...payload, runId: "run_abc" };
const { signal } = new AbortController();
const params: Params = { ctx: { run: { id: "run_abc" } }, signal };

/** As Drizzle throws it: the values of the query are in the message. */
const quoting = () => Object.assign(new Error("Failed query: params: Hannah and the lost sheep"), { code: "57P01" });

const thrownBy = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (error: unknown) => error as Error,
  );

function expectNothingQuoted(error: Error | null) {
  expect(error).toBeInstanceOf(RunError);
  expect(`${error!.message} ${error!.stack}`).not.toContain("Hannah");
  expect(error!.cause).toBeUndefined();
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe.each([
  ["make-book", makeBookTask, 5, 3600],
  ["make-part", makePartTask, 4, 900],
])("%s", (id, task, total, maxDuration) => {
  it("has its own queue and time limit, and the config's tries", () => {
    const options = given(task);
    expect(options).toMatchObject({ id, concurrency: { total }, maxDuration });
    expect(options.retry).toBeUndefined();
  });

  it("runs the job with its count, its run's id, and the signal", async () => {
    runJob.mockResolvedValue({ result: "done" });

    expect(await given(task).run(payload, params)).toEqual({ result: "done" });
    expect(runJob.mock.calls).toEqual([[expect.objectContaining({ db }), run, signal]]);
  });

  it("fails the job once its last try has thrown", async () => {
    await given(task).onFailure({ payload, error: new Error("It threw"), ...params });
    expect(failRun.mock.calls).toEqual([[expect.objectContaining({ db }), run]]);
  });

  // The worker's process is killed as soon as this hook is over.
  it.each([
    ["ends", () => Promise.resolve({ result: "stopped" })],
    ["throws", () => Promise.reject(quoting())],
  ])("on a cancel waits until the run %s, and throws nothing", async (_, ending) => {
    let settle = () => {};
    const runPromise = new Promise<void>((resolve) => (settle = resolve)).then(ending);
    const over = vi.fn();
    const hook = given(task).onCancel({ payload, runPromise, ...params }).then(over);
    await new Promise((resolve) => setImmediate(resolve));
    expect(over).not.toHaveBeenCalled();

    settle();
    await hook;
    expect(over.mock.calls).toEqual([[undefined]]);
  });

  it("throws on a payload that is not a job, and touches nothing", async () => {
    const bad = { jobId: "Hannah", resumes: 0 };
    expectNothingQuoted(await thrownBy(given(task).run(bad, params)));
    expectNothingQuoted(await thrownBy(given(task).onFailure({ payload: bad, error: null, ...params })));
    expect(runJob).not.toHaveBeenCalled();
    expect(failRun).not.toHaveBeenCalled();
  });

  it("passes on the runner's own error as it is", async () => {
    const error = new RunError(quoting());
    runJob.mockRejectedValue(error);
    expect(await thrownBy(given(task).run(payload, params))).toBe(error);
  });

  it("says nothing of the database's message when the job cannot be failed", async () => {
    failRun.mockRejectedValue(quoting());
    const error = await thrownBy(given(task).onFailure({ payload, error: null, ...params }));
    expectNothingQuoted(error);
    expect(error!.message).toContain("57P01");
  });
});

describe("sweep-jobs", () => {
  it("runs every five minutes, one at a time, once", () => {
    expect(given(sweepJobsTask)).toMatchObject({
      id: "sweep-jobs",
      cron: "*/5 * * * *",
      ttl: "5m",
      maxDuration: 240,
      retry: { maxAttempts: 1 },
      concurrency: { total: 1 },
    });
  });

  it("sweeps with the background runs at hand", async () => {
    const answer = { looked: 3, restarted: 1, failed: 0 };
    sweepJobs.mockResolvedValue(answer);

    expect(await given(sweepJobsTask).run({}, params)).toEqual(answer);
    expect(sweepJobs.mock.calls).toEqual([[expect.objectContaining({ db, runs: triggerRuns })]]);
  });

  it("says nothing of the database's message when the jobs cannot be read", async () => {
    sweepJobs.mockRejectedValue(quoting());
    const error = await thrownBy(given(sweepJobsTask).run({}, params));
    expectNothingQuoted(error);
    expect(error!.message).toContain("57P01");
  });
});
