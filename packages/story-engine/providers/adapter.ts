import type { z } from "zod";
import { CAPABILITY_METHODS, type Capability, type MethodInput, type MethodName, type MethodOutput } from "../contract";
import { ProviderError, type ProviderErrorCode } from "./errors";

export type CallContext = {
  /** Aborted when the job is cancelled: throw `job_ended`. */
  signal?: AbortSignal;
  /** How long the call may take: past it, throw `provider_timeout`. Unset, the adapter decides. */
  timeoutMs?: number;
};

export type CallResult<Output> = {
  output: Output;
  /** What the call cost. 0 from a mock. */
  costUsd: number;
  providerRequestId: string | null;
};

export type AdapterMethod<C extends Capability, M extends MethodName<C>> = (
  input: MethodInput<C, M>,
  context: CallContext,
) => Promise<CallResult<MethodOutput<C, M>>>;

/** What does one capability. App code and the stages depend on this, never on a vendor. */
export type Adapter<C extends Capability> = {
  readonly capability: C;
  readonly provider: string;
  readonly model: string;
} & { readonly [M in MethodName<C>]: AdapterMethod<C, M> };

export type StoryPlanAdapter = Adapter<"story_plan">;
export type StoryAdapter = Adapter<"story">;
export type RewriteAdapter = Adapter<"rewrite">;
export type FaithfulnessAdapter = Adapter<"faithfulness">;
export type PictureAdapter = Adapter<"picture">;
export type PictureCheckAdapter = Adapter<"picture_check">;
export type VoiceAdapter = Adapter<"voice">;
export type ScreenAdapter = Adapter<"screen">;

function parse(schema: z.ZodType, value: unknown, code: ProviderErrorCode, what: string): unknown {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  // Where and why, never the words themselves.
  const issues = result.error.issues.map((issue) => `${issue.path.join(".") || "it"}: ${issue.message}`);
  throw new ProviderError(code, `${what} does not fit the contract (${issues.join("; ")})`, { cause: result.error });
}

/**
 * Makes one method of an adapter from the work it does. The input is parsed before `run` and the
 * output after it, so every adapter, real or mock, keeps to the contract the same way. `run` may
 * return the provider's answer as it came.
 */
export function adapterMethod<C extends Capability, M extends MethodName<C>>(
  capability: C,
  method: M,
  run: (input: MethodInput<C, M>, context: CallContext) => Promise<CallResult<unknown>>,
): AdapterMethod<C, M> {
  const methods = CAPABILITY_METHODS[capability] as Record<string, { input: z.ZodType; output: z.ZodType }>;
  const schemas = methods[method]!;
  return async (input, context) => {
    const parsed = parse(schemas.input, input, "provider_error", `The input of ${capability}.${method}`);
    const result = await run(parsed as MethodInput<C, M>, context);
    const output = parse(schemas.output, result.output, "invalid_output", `The answer of ${capability}.${method}`);
    return { ...result, output: output as MethodOutput<C, M> };
  };
}
