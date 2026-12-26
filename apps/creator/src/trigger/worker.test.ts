import { noCredits } from "@swistory/story-engine/stages";
import { triggerRuns } from "./runs";
import { workerDeps } from "./worker";

const logger = { error: vi.fn(), info: vi.fn() };
const db = { name: "the database" };
vi.mock("@trigger.dev/sdk", () => ({ logger: { error: (...a: unknown[]) => logger.error(...a), info: (...a: unknown[]) => logger.info(...a) } }));
vi.mock("@swistory/shared/db", () => ({ getDb: () => db }));

beforeEach(() => {
  vi.resetAllMocks();
});

describe("what the worker gives the stages", () => {
  it("is the real database, runs, and clock, and the mock adapters when no provider is set", async () => {
    const deps = workerDeps();

    expect(deps).toMatchObject({ db, credits: noCredits, runs: triggerRuns });
    expect(Math.abs(deps.now().getTime() - Date.now())).toBeLessThan(1000);
    expect(deps.adapter("picture")).toMatchObject({ provider: "mock" });
  });

  it("reads the sample's files, and gives them an address nothing opens", async () => {
    const { files } = workerDeps();

    expect((await files.get("sample/cover.png"))?.mimeType).toBe("image/png");
    expect(await files.urlFor("sample/cover.png", { expiresInSeconds: 60 })).toBe("mock:sample/cover.png");
  });

  it("logs what went wrong as an error, and the rest as news", () => {
    const { log } = workerDeps();
    log("run_error", { code: "57P01" });
    log("part_failed", { number: 3 });
    log("something_done", { number: 4 });

    expect(logger.error.mock.calls).toEqual([
      ["run_error", { code: "57P01" }],
      ["part_failed", { number: 3 }],
    ]);
    expect(logger.info.mock.calls).toEqual([["something_done", { number: 4 }]]);
  });

  it("never throws from the log", () => {
    logger.error.mockImplementation(() => {
      throw new Error("The log is full");
    });
    expect(() => workerDeps().log("run_error", {})).not.toThrow();
  });
});

describe("the wait", () => {
  const LONG_MS = 60_000;

  it("waits", async () => {
    const before = performance.now();
    await workerDeps().wait(30);
    expect(performance.now() - before).toBeGreaterThanOrEqual(25);
  });

  it("ends at once when its signal aborts, or has already", async () => {
    const before = performance.now();
    const stop = new AbortController();
    const waiting = workerDeps().wait(LONG_MS, stop.signal);
    stop.abort();

    await expect(waiting).rejects.toMatchObject({ name: "AbortError" });
    await expect(workerDeps().wait(LONG_MS, stop.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(performance.now() - before).toBeLessThan(1000);
  });
});
