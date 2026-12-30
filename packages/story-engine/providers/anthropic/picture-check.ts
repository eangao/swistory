import { z } from "zod";
import { CAPABILITY_METHODS, type MethodInput } from "../../contract";
import { pictureCheckPrompt } from "../../prompts";
import { adapterMethod, type Adapter } from "../adapter";
import { ProviderError } from "../errors";
import { readMadeFile } from "../made-file";
import { withinTime } from "../within-time";
import type { Ask, AskPicture } from "./ask";
import { askUntilFits, readWith, ROOM, TIME_MS } from "./fit";
import type { AnthropicModel } from "./models";

const shape = z.object({ safe: z.boolean(), reasons: z.array(z.string()) });

/** The most the service takes of one picture, in characters of base64. */
const MAX_PICTURE_BASE64 = 5 * 1024 * 1024;

/** The types of picture the service reads. */
const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

type Input = MethodInput<"picture_check", "check">["picture"];

/** A picture that cannot be sent is an error, never a pass. */
async function pictureOf({ url, mimeType }: Input, signal: AbortSignal): Promise<AskPicture> {
  if (!PICTURE_TYPES.includes(mimeType)) {
    throw new ProviderError("provider_error", "The picture to check is of a type that cannot be checked");
  }
  let bytes: Uint8Array;
  try {
    bytes = await readMadeFile({ url }, { signal });
  } catch (error) {
    // The reader's own message may quote the address, so only its code goes on.
    const code = error instanceof ProviderError ? error.code : "provider_error";
    throw new ProviderError(code, "The picture to check could not be read");
  }
  const data = Buffer.from(bytes).toString("base64");
  if (!data) throw new ProviderError("provider_error", "The picture to check is empty");
  if (data.length > MAX_PICTURE_BASE64) {
    throw new ProviderError("provider_error", "The picture to check is too large to check");
  }
  return { mimeType, data };
}

/** The safety check of a made picture. */
export function createPictureCheck(ask: Ask, model: AnthropicModel): Adapter<"picture_check"> {
  return {
    capability: "picture_check",
    provider: "anthropic",
    model,
    check: adapterMethod("picture_check", "check", (input, context) =>
      withinTime(context, TIME_MS.other, async (signal) =>
        askUntilFits(ask, {
          what: "picture_check.check",
          model,
          effort: "low",
          prompt: pictureCheckPrompt(),
          picture: await pictureOf(input.picture, signal),
          shape,
          maxTokens: ROOM.other,
          signal,
          read: ({ safe, reasons }) =>
            readWith(CAPABILITY_METHODS.picture_check.check.output, {
              safe,
              reasons: safe ? [] : reasons.filter((reason) => reason.trim()),
            }),
          // A picture the service will not even look at is not for a child.
          refused: () => ({ safe: false, reasons: [] }),
        }),
      ),
    ),
  };
}
