import type { Capability } from "../contract";
import type { Adapter } from "./adapter";
import { anthropic } from "./anthropic";
import { falImage } from "./fal-image";
import { createMock, isMockModel } from "./mock";

/** What a provider can do. A function answers null for a model the provider does not have. */
export type Builders = { [C in Capability]?: (model: string) => Adapter<C> | null };

/**
 * Every provider the app has, by the name used in PROVIDER_<CAPABILITY>. Roadmap items 10, 11, and
 * 12 each add their own lines here, and this is the only file they share:
 *
 *   acme: { picture: (model) => createAcmePicture(model) },
 */
const PROVIDERS: Record<string, Builders> = { anthropic, fal: falImage };

/** The adapter for a setting, or null when the app has no such provider, model, or pairing. */
export function buildAdapter<C extends Capability>(capability: C, provider: string, model: string): Adapter<C> | null {
  if (provider === "mock") return isMockModel(model) ? createMock(capability, model) : null;
  const builders = Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider] : undefined;
  const build: Builders[C] | undefined = builders?.[capability];
  return build ? build(model) : null;
}
