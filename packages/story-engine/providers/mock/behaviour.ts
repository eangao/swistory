import type { CallContext } from "../adapter";
import { ProviderError } from "../errors";

/** The model part of `mock:<model>`: how the mock behaves. */
export const MOCK_MODELS = ["sample", "fail", "refuse", "slow"] as const;
export type MockModel = (typeof MOCK_MODELS)[number];
export const isMockModel = (model: string): model is MockModel => (MOCK_MODELS as readonly string[]).includes(model);

const SLOW_MS = 2000;

function wait(ms: number, { signal, timeoutMs = Infinity }: CallContext): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (end: () => void) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      end();
    };
    const onAbort = () => finish(() => reject(new ProviderError("job_ended", "The job ended")));
    const timer = setTimeout(
      () =>
        finish(() =>
          timeoutMs < ms ? reject(new ProviderError("provider_timeout", "The mock took too long")) : resolve(),
        ),
      Math.min(ms, timeoutMs),
    );
    signal?.addEventListener("abort", onAbort);
  });
}

/** Fails, refuses, or waits, as the model says. */
export async function behave(model: MockModel, context: CallContext): Promise<void> {
  if (context.signal?.aborted) throw new ProviderError("job_ended", "The job ended");
  if (model === "fail") throw new ProviderError("provider_unavailable", "The mock is set to fail");
  if (model === "refuse") throw new ProviderError("provider_refused", "The mock is set to refuse");
  if (model === "slow") await wait(SLOW_MS, context);
}
