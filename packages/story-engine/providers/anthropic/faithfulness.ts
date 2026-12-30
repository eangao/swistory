import { z } from "zod";
import { faithfulnessNoteSchema } from "../../contract";
import { faithfulnessPrompt } from "../../prompts";
import { adapterMethod, type Adapter } from "../adapter";
import type { Ask } from "./ask";
import { askUntilFits, readWith, ROOM, TIME_MS } from "./fit";
import type { AnthropicModel } from "./models";
import { withinTime } from "../within-time";

const shape = z.object({ notes: z.array(z.object({ pageNumber: z.number(), note: z.string() })) });

/** The notes of an answer, each held to a page the story has. */
function notesOf(pageCount: number) {
  const { pageNumber } = faithfulnessNoteSchema.shape;
  return z.object({
    notes: z.array(
      faithfulnessNoteSchema.extend({ pageNumber: pageNumber.max(pageCount, `this story has ${pageCount} pages`) }),
    ),
  });
}

/** What a Bible story added to its passage. */
export function createFaithfulness(ask: Ask, model: AnthropicModel): Adapter<"faithfulness"> {
  return {
    capability: "faithfulness",
    provider: "anthropic",
    model,
    check: adapterMethod("faithfulness", "check", (input, context) =>
      withinTime(context, TIME_MS.other, (signal) =>
        askUntilFits(ask, {
          what: "faithfulness.check",
          model,
          effort: "high",
          prompt: faithfulnessPrompt(input),
          shape,
          maxTokens: ROOM.other,
          signal,
          read: (answer) => {
            const { output, problems } = readWith(notesOf(input.pages.length), answer);
            return { output: output?.notes ?? null, problems };
          },
        }),
      ),
    ),
  };
}
