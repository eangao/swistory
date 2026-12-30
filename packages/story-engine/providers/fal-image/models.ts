// The two picture models: where each is asked, what is sent with the prompt, and what flux-3 costs.

export type FalModel = "flux-3" | "nano-banana-3";

/**
 * TO FILL IN by the terminal stage, from the model's own page: the public list price in US dollars
 * of one picture at 2K. null makes the adapter refuse to build. nano-banana-3 needs none, since the
 * service reports its cost with each answer.
 */
export const FLUX_3_USD_PER_PICTURE: number | null = null;

type ModelSetup = {
  /** With no picture to go by. */
  fromWords: string;
  /** With characters, whose pictures go along as `image_urls`. */
  fromPictures: string;
  /** Sent every time: the shape, the service's filter at its strictest, and nothing added to our words. */
  settings: Record<string, unknown>;
};

export const FAL_MODELS: Record<FalModel, ModelSetup> = {
  "flux-3": {
    fromWords: "blackforestlabs/flux-3/text-to-image",
    fromPictures: "blackforestlabs/flux-3/edit-image",
    settings: {
      aspect_ratio: "4:3",
      resolution: "2k",
      safety_tolerance: 0,
      // A PNG of this size may be too large to check, and is slow on a phone.
      output_format: "jpeg",
      enable_prompt_expansion: false,
    },
  },
  "nano-banana-3": {
    fromWords: "google/nano-banana-3",
    fromPictures: "google/nano-banana-3/edit",
    settings: {
      aspect_ratio: "4:3",
      resolution: "2K",
      safety_tolerance: "1",
      output_format: "jpeg",
      num_images: 1,
      enable_web_search: false,
      enable_image_search: false,
    },
  },
};

export const isFalModel = (name: string): name is FalModel => Object.hasOwn(FAL_MODELS, name);
