import type { ProviderEnv } from "@swistory/shared/env";
import type { Capability } from "../contract";
import type { Adapter } from "./adapter";
import { buildAdapter } from "./build-adapter";
import { ProviderError } from "./errors";

const ENV_NAMES = {
  story_plan: "PROVIDER_STORY_PLAN",
  story: "PROVIDER_STORY",
  rewrite: "PROVIDER_REWRITE",
  faithfulness: "PROVIDER_FAITHFULNESS",
  picture: "PROVIDER_PICTURE",
  picture_check: "PROVIDER_PICTURE_CHECK",
  voice: "PROVIDER_VOICE",
  screen: "PROVIDER_SCREEN",
} satisfies Record<Capability, keyof ProviderEnv>;

/** What makes something a person will see or hear. Once one is real, the safety checks must be too. */
const MAKERS: Capability[] = ["story_plan", "story", "rewrite", "picture", "voice"];
const SAFETY: Capability[] = ["screen", "picture_check"];

// An error names the variable and never its value: a key pasted in the wrong place stays private.
const bad = (capability: Capability, problem: string) =>
  new ProviderError("provider_error", `${ENV_NAMES[capability]} ${problem}. See .env.example.`);

function readSetting(capability: Capability, env: ProviderEnv): { provider: string; model: string } {
  const value = env[ENV_NAMES[capability]]?.trim();
  if (!value || value === "mock") return { provider: "mock", model: "sample" };
  // The first colon only: a model's own name may have one.
  const colon = value.indexOf(":");
  const provider = value.slice(0, Math.max(colon, 0)).trim();
  const model = value.slice(colon + 1).trim();
  if (colon < 0 || !provider || !model) throw bad(capability, "is not <provider>:<model>");
  return { provider, model };
}

/**
 * The adapter for a capability. It reads no env itself: pass `providerEnv()` from
 * @swistory/shared/env, or a test's own record.
 *
 * It fails closed. The mock screen and the mock picture check pass everything, so with any real
 * maker they are an error, never a quiet pass.
 */
export function resolveProvider<C extends Capability>(capability: C, env: ProviderEnv): Adapter<C> {
  const { provider, model } = readSetting(capability, env);

  if (
    provider === "mock" &&
    SAFETY.includes(capability) &&
    MAKERS.some((maker) => readSetting(maker, env).provider !== "mock")
  ) {
    throw bad(capability, "is the mock, which checks nothing, while another provider is real");
  }

  const adapter = buildAdapter(capability, provider, model);
  if (!adapter) throw bad(capability, "names a provider or a model this app does not have");
  return adapter;
}
