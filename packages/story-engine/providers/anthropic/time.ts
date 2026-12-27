import type { CallContext } from "../adapter";
import { ProviderError } from "../errors";

/**
 * Does the work inside the time allowed: `context.timeoutMs`, or the default when it is unset. The
 * work is raced, not only aborted, so work that is slow to look at its signal cannot hold the
 * caller past its time.
 */
export async function withinTime<T>(
  context: CallContext,
  defaultMs: number,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const { signal, timeoutMs = defaultMs } = context;
  if (signal?.aborted) throw new ProviderError("job_ended", "The job ended");

  const controller = new AbortController();
  let stop!: (error: ProviderError) => void;
  const stopped = new Promise<never>((_resolve, reject) => {
    stop = (error) => {
      // Before the abort, so this error wins over what the aborted work throws.
      reject(error);
      controller.abort();
    };
  });
  const onJobEnd = () => stop(new ProviderError("job_ended", "The job ended"));
  const timer = setTimeout(
    () => stop(new ProviderError("provider_timeout", `There was no answer in ${timeoutMs / 1000} seconds`)),
    timeoutMs,
  );
  signal?.addEventListener("abort", onJobEnd, { once: true });

  try {
    return await Promise.race([stopped, work(controller.signal)]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onJobEnd);
  }
}
