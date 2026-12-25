import { NotFoundError } from "@trigger.dev/sdk";
import { runOf, triggerRuns } from "./runs";

const trigger = vi.fn();
const createKey = vi.fn();
const cancel = vi.fn();
const retrieve = vi.fn();
vi.mock("@trigger.dev/sdk", async (original) => ({
  NotFoundError: (await original<typeof import("@trigger.dev/sdk")>()).NotFoundError,
  tasks: { trigger: (...args: unknown[]) => trigger(...args) },
  idempotencyKeys: { create: (...args: unknown[]) => createKey(...args) },
  runs: {
    cancel: (...args: unknown[]) => cancel(...args),
    retrieve: (...args: unknown[]) => retrieve(...args),
  },
}));

const jobId = "3f0c8f5e-6a0e-4d7e-9a51-0d9a7f6b1c22";

beforeEach(() => {
  vi.resetAllMocks();
});

describe("starting a run", () => {
  it("triggers the task by its name, with one key for a job and its count everywhere", async () => {
    createKey.mockResolvedValue("the-key");
    trigger.mockResolvedValue({ id: "run_abc" });

    expect(await triggerRuns.start({ task: "make-part", jobId, resumes: 2 })).toBe("run_abc");
    // Global: the sweeper starts runs from inside a run, and a plain key would be that run's own.
    expect(createKey.mock.calls).toEqual([[["making", jobId, "2"], { scope: "global" }]]);
    expect(trigger.mock.calls).toEqual([["make-part", { jobId, resumes: 2 }, { idempotencyKey: "the-key" }]]);
  });

  it("cancels by the run's id", async () => {
    await triggerRuns.cancel("run_abc");
    expect(cancel.mock.calls).toEqual([["run_abc"]]);
  });
});

describe("looking at a run", () => {
  const finishedAt = new Date("2026-12-25T10:00:00Z");
  const expiredAt = new Date("2026-12-25T11:00:00Z");
  const updatedAt = new Date("2026-12-25T12:00:00Z");

  // Typed by the SDK's own list: a status it gains or loses fails typecheck here.
  type Status = Awaited<ReturnType<typeof import("@trigger.dev/sdk").runs.retrieve>>["status"];
  const expected: Record<Status, "alive" | "lost" | "failed"> = {
    PENDING_VERSION: "alive",
    QUEUED: "alive",
    DEQUEUED: "alive",
    EXECUTING: "alive",
    WAITING: "alive",
    DELAYED: "alive",
    COMPLETED: "lost",
    CANCELED: "lost",
    CRASHED: "lost",
    SYSTEM_FAILURE: "lost",
    EXPIRED: "lost",
    FAILED: "failed",
    TIMED_OUT: "failed",
  };

  it.each(Object.entries(expected))("%s is %s", async (status, how) => {
    retrieve.mockResolvedValue({ status, finishedAt, updatedAt });

    expect(await triggerRuns.look("run_abc")).toEqual(
      how === "alive" ? { state: "alive" } : { state: "ended", how, endedAt: finishedAt },
    );
    expect(retrieve).toHaveBeenCalledWith("run_abc");
  });

  it("takes the best time it has for the end", async () => {
    retrieve.mockResolvedValueOnce({ status: "EXPIRED", expiredAt, updatedAt });
    expect(await triggerRuns.look("run_abc")).toMatchObject({ endedAt: expiredAt });

    retrieve.mockResolvedValueOnce({ status: "CRASHED", updatedAt });
    expect(await triggerRuns.look("run_abc")).toMatchObject({ endedAt: updatedAt });
  });

  it("a run nobody knows is lost, with no time", async () => {
    retrieve.mockRejectedValue(new NotFoundError(404, undefined, "Run not found", undefined));
    expect(await triggerRuns.look("run_abc")).toEqual({ state: "ended", how: "lost", endedAt: null });
  });

  it("any other error is thrown: not being able to ask says nothing about the run", async () => {
    const error = new Error("The network is down");
    retrieve.mockRejectedValue(error);
    await expect(triggerRuns.look("run_abc")).rejects.toBe(error);
  });
});

describe("what a run is given", () => {
  it("is the job, its count of resumes, and the run's own id", () => {
    expect(runOf({ jobId, resumes: 1 }, { run: { id: "run_abc" } })).toEqual({ jobId, resumes: 1, runId: "run_abc" });
  });

  it.each([
    undefined,
    {},
    { jobId },
    { jobId: "not-an-id", resumes: 0 },
    { jobId, resumes: -1 },
    { jobId, resumes: 0.5 },
    { jobId, resumes: "1" },
  ])("refuses %j", (payload) => {
    expect(() => runOf(payload, { run: { id: "run_abc" } })).toThrow();
  });
});
