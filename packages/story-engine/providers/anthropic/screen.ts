import { z } from "zod";
import { CAPABILITY_METHODS } from "../../contract";
import { screenPrompt } from "../../prompts";
import { adapterMethod, type Adapter } from "../adapter";
import type { Ask } from "./ask";
import { askUntilFits, readWith, ROOM, TIME_MS } from "./fit";
import type { AnthropicModel } from "./models";
import { withinTime } from "../within-time";

const shape = z.object({ allowed: z.boolean(), reason: z.string().nullable() });

/** The safety check of what a grown-up typed. */
export function createScreen(ask: Ask, model: AnthropicModel): Adapter<"screen"> {
  return {
    capability: "screen",
    provider: "anthropic",
    model,
    check: adapterMethod("screen", "check", (input, context) =>
      withinTime(context, TIME_MS.other, (signal) =>
        askUntilFits(ask, {
          what: "screen.check",
          model,
          effort: "low",
          prompt: screenPrompt(input),
          shape,
          maxTokens: ROOM.other,
          signal,
          read: ({ allowed, reason }) =>
            readWith(CAPABILITY_METHODS.screen.check.output, {
              allowed,
              // A blank reason counts as none: the screen then uses its own words.
              reason: allowed || !reason?.trim() ? null : reason,
            }),
          // Words the service will not even look at are not for a children's book.
          refused: () => ({ allowed: false, reason: null }),
        }),
      ),
    ),
  };
}
