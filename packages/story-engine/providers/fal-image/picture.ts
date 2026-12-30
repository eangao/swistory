import { characterPrompt, coverPrompt, pagePrompt } from "../../styles";
import { adapterMethod, type Adapter, type CallContext, type CallResult } from "../adapter";
import { ProviderError } from "../errors";
import { withinTime } from "../within-time";
import type { Draw, Drawn } from "./draw";
import { FAL_MODELS, FLUX_3_USD_PER_PICTURE, type FalModel } from "./models";

const TIME_MS = 180_000;

/** The service fetches a reference itself, so it has to be on the open web. */
function addressesOf(references: readonly { url: string }[]): string[] {
  return references.map(({ url }) => {
    if (url.startsWith("https://")) return url;
    throw new ProviderError(
      "provider_error",
      "The picture service cannot read a reference picture: the file store must be a real bucket",
    );
  });
}

/** The pictures of characters, pages, and covers, on one of the two models. */
export function createPicture(
  draw: Draw,
  model: FalModel,
  prices: { "flux-3": number | null } = { "flux-3": FLUX_3_USD_PER_PICTURE },
): Adapter<"picture"> {
  const { fromWords, fromPictures, settings } = FAL_MODELS[model];
  const price = model === "flux-3" ? prices[model] : null;
  // Refused here and not at the first call: nothing is drawn whose cost cannot be written down.
  if (model === "flux-3" && price === null) {
    throw new ProviderError("provider_error", "The list price in fal-image/models.ts is not filled in");
  }

  function costOf({ costUsd }: Drawn): number {
    const cost = price ?? costUsd;
    // A paid picture written down as free would hide the spending.
    if (cost === null) throw new ProviderError("invalid_output", "The picture service reported no cost");
    return cost;
  }

  async function make(
    prompt: string,
    references: readonly { url: string }[],
    context: CallContext,
  ): Promise<CallResult<unknown>> {
    const urls = addressesOf(references);
    const request = urls.length
      ? { endpoint: fromPictures, input: { prompt, ...settings, image_urls: urls } }
      : { endpoint: fromWords, input: { prompt, ...settings } };
    const drawn = await withinTime(context, TIME_MS, (signal) => draw({ ...request, signal }));
    return { output: drawn.picture, costUsd: costOf(drawn), providerRequestId: drawn.requestId };
  }

  return {
    capability: "picture",
    provider: "fal",
    model,
    characterReference: adapterMethod("picture", "characterReference", (input, context) =>
      make(characterPrompt(input), [], context),
    ),
    pagePicture: adapterMethod("picture", "pagePicture", (input, context) =>
      make(pagePrompt(input), input.references, context),
    ),
    coverArt: adapterMethod("picture", "coverArt", (input, context) =>
      make(coverPrompt(input), input.references, context),
    ),
  };
}
