/**
 * - `provider_unavailable`: an outage. The only one worth another try.
 * - `provider_refused`: the provider would not make it.
 * - `provider_error`: a bad request or a bad setting.
 * - `provider_timeout`: it did not answer in time.
 * - `invalid_output`: the answer did not parse.
 * - `job_ended`: the job is no longer running or its book is gone, so no call may open on it.
 */
export type ProviderErrorCode =
  | "provider_unavailable"
  | "provider_refused"
  | "provider_error"
  | "provider_timeout"
  | "invalid_output"
  | "job_ended";

export class ProviderError extends Error {
  override readonly name = "ProviderError";
  readonly retryable: boolean;

  constructor(
    readonly code: ProviderErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.retryable = code === "provider_unavailable";
  }
}

/** Anything thrown that is not already a ProviderError counts as an outage. */
export function asProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new ProviderError("provider_unavailable", message, { cause: error });
}
