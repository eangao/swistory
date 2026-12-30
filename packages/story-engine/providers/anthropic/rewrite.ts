import { z } from "zod";
import { pageTextFor } from "../../contract";
import { rewritePrompt } from "../../prompts";
import { adapterMethod, type Adapter } from "../adapter";
import type { Ask } from "./ask";
import { askUntilFits, readWith, ROOM, TIME_MS } from "./fit";
import type { AnthropicModel } from "./models";
import { withinTime } from "../within-time";

const shape = z.object({ text: z.string() });

/** New words for one page. */
export function createRewrite(ask: Ask, model: AnthropicModel): Adapter<"rewrite"> {
  return {
    capability: "rewrite",
    provider: "anthropic",
    model,
    rewritePage: adapterMethod("rewrite", "rewritePage", (input, context) =>
      withinTime(context, TIME_MS.other, (signal) =>
        askUntilFits(ask, {
          what: "rewrite.rewritePage",
          model,
          effort: "medium",
          prompt: rewritePrompt(input),
          shape,
          maxTokens: ROOM.other,
          signal,
          // The page is held to the most words its age allows.
          read: (answer) => readWith(z.object({ text: pageTextFor(input.ageBand) }), answer),
        }),
      ),
    ),
  };
}
