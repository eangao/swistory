import { anthropicApiKey } from "@swistory/shared/env";
import type { Capability } from "../../contract";
import type { Adapter } from "../adapter";
import type { Builders } from "../build-adapter";
import type { Ask } from "./ask";
import { createAsk } from "./client";
import { createFaithfulness } from "./faithfulness";
import { isAnthropicModel, type AnthropicModel } from "./models";
import { createPictureCheck } from "./picture-check";
import { createRewrite } from "./rewrite";
import { createScreen } from "./screen";
import { createStory } from "./story";
import { createStoryPlan } from "./story-plan";

// The key is read at the first call, so an adapter can be built with none set. In a function of its
// own, so that nothing of the env module is touched while this one loads.
const ask = createAsk({ apiKey: () => anthropicApiKey() });

const build =
  <C extends Capability>(create: (ask: Ask, model: AnthropicModel) => Adapter<C>) =>
  (model: string) =>
    isAnthropicModel(model) ? create(ask, model) : null;

/** What this provider can do, for PROVIDERS in `build-adapter.ts`. */
export const anthropic: Builders = {
  screen: build(createScreen),
  story_plan: build(createStoryPlan),
  story: build(createStory),
  rewrite: build(createRewrite),
  faithfulness: build(createFaithfulness),
  picture_check: build(createPictureCheck),
};
