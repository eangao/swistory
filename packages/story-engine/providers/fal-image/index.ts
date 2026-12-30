import { falKey } from "@swistory/shared/env";
import type { Builders } from "../build-adapter";
import { createDraw } from "./client";
import { isFalModel } from "./models";
import { createPicture } from "./picture";

// The key is read at the first call, so an adapter can be built with none set. In a function of its
// own, so that nothing of the env module is touched while this one loads.
const draw = createDraw({ apiKey: () => falKey() });

/** What this provider can do, for PROVIDERS in `build-adapter.ts`. */
export const falImage: Builders = {
  picture: (model) => (isFalModel(model) ? createPicture(draw, model) : null),
};
