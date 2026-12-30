import { withinTime } from "./within-time";

const never = () => new Promise<never>(() => {});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Watches a promise without waiting for it, so a test can say when it ended. */
function watch(promise: Promise<unknown>) {
  const seen: { error?: unknown } = {};
  promise.catch((error: unknown) => {
    seen.error = error;
  });
  return seen;
}

describe("withinTime", () => {
  it.each([
    ["the time it was given", { timeoutMs: 1000 }, 1000],
    ["the default when it was given none", {}, 5000],
  ])("ends work that ignores its signal at %s", async (_case, context, ms) => {
    let signal: AbortSignal | undefined;
    const seen = watch(
      withinTime(context, 5000, (given) => {
        signal = given;
        return never();
      }),
    );

    await vi.advanceTimersByTimeAsync(ms - 1);
    expect(seen.error).toBeUndefined();
    expect(signal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(seen.error).toMatchObject({ code: "provider_timeout" });
    expect(signal?.aborted).toBe(true);
  });

  it("does not start work for a job that has already ended", async () => {
    const work = vi.fn(never);

    await expect(withinTime({ signal: AbortSignal.abort() }, 5000, work)).rejects.toMatchObject({ code: "job_ended" });
    expect(work).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ends at once when the job ends in the middle", async () => {
    const job = new AbortController();
    let signal: AbortSignal | undefined;
    const seen = watch(
      withinTime({ signal: job.signal }, 5000, (given) => {
        signal = given;
        return never();
      }),
    );

    job.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.error).toMatchObject({ code: "job_ended" });
    expect(signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("its own error wins over what the aborted work throws", async () => {
    const abortable = (signal: AbortSignal) =>
      new Promise<never>((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("the work was aborted")));
      });
    const job = new AbortController();
    const ended = watch(withinTime({ signal: job.signal }, 5000, abortable));
    const late = watch(withinTime({}, 1000, abortable));

    job.abort();
    await vi.advanceTimersByTimeAsync(1000);
    expect(ended.error).toMatchObject({ code: "job_ended" });
    expect(late.error).toMatchObject({ code: "provider_timeout" });
  });

  it("returns what the work made in time, and leaves no timer", async () => {
    await expect(withinTime({ timeoutMs: 1000 }, 5000, async () => "made")).resolves.toBe("made");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("passes on an error of the work's own, and leaves no timer", async () => {
    const error = new Error("its own");

    await expect(withinTime({}, 5000, () => Promise.reject(error))).rejects.toBe(error);
    expect(vi.getTimerCount()).toBe(0);
  });
});
