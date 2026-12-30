import type { MethodInput } from "../../contract";
import { characterPrompt, coverPrompt, pagePrompt } from "../../styles";
import type { Draw, Drawn, DrawRequest } from "./draw";
import type { FalModel } from "./models";
import { createPicture } from "./picture";

const PRICE = 0.5;
const REPORTED = 0.25;
const address = (name: string) => `https://files.example.com/${name}.png?token=SECRET`;

const drawn = (over: Partial<Drawn> = {}): Drawn => ({
  picture: { url: "https://files.example.com/made.jpg", mimeType: "image/jpeg", width: 2304, height: 1728 },
  requestId: "req_recorded_picture",
  costUsd: REPORTED,
  ...over,
});

/** A `Draw` that keeps its requests and answers with what it is given. */
function keeping(answer: () => Promise<Drawn> = async () => drawn()) {
  const requests: DrawRequest[] = [];
  const draw: Draw = (request) => {
    requests.push(request);
    return answer();
  };
  return { draw, requests };
}

const adapterOn = (model: FalModel, draw: Draw) => createPicture(draw, model, { "flux-3": PRICE });

const character: MethodInput<"picture", "characterReference"> = {
  character: { name: "Ruth", description: "A young woman in a brown robe." },
  styleId: "soft-watercolor",
  kind: "bible",
};

const page: MethodInput<"picture", "pagePicture"> = {
  scene: "Ruth gathers barley in a field.",
  styleId: "soft-watercolor",
  ageBand: "6-8",
  references: [],
  kind: "bible",
};

const references = [
  { url: address("ruth"), mimeType: "image/png", name: "Ruth" },
  { url: address("boaz"), mimeType: "image/png", name: "Boaz" },
];
const withCharacters = { ...page, references };
const cover: MethodInput<"picture", "coverArt"> = { ...page, titlePosition: "top" };

const FLUX = {
  aspect_ratio: "4:3",
  resolution: "2k",
  safety_tolerance: 0,
  output_format: "jpeg",
  enable_prompt_expansion: false,
};
const NANO = {
  aspect_ratio: "4:3",
  resolution: "2K",
  safety_tolerance: "1",
  output_format: "jpeg",
  num_images: 1,
  enable_web_search: false,
  enable_image_search: false,
};

describe.each<[FalModel, object, string, string]>([
  ["flux-3", FLUX, "blackforestlabs/flux-3/text-to-image", "blackforestlabs/flux-3/edit-image"],
  ["nano-banana-3", NANO, "google/nano-banana-3", "google/nano-banana-3/edit"],
])("%s", (model, settings, fromWords, fromPictures) => {
  async function sent(call: (adapter: ReturnType<typeof adapterOn>) => Promise<unknown>) {
    const { draw, requests } = keeping();
    await call(adapterOn(model, draw));
    expect(requests).toHaveLength(1);
    const { endpoint, input } = requests[0]!;
    return { endpoint, input };
  }

  it("is named as the adapter's model", () => {
    expect(adapterOn(model, keeping().draw)).toMatchObject({ capability: "picture", provider: "fal", model });
  });

  it("draws a character from words alone, with the character's prompt", async () => {
    expect(await sent((adapter) => adapter.characterReference(character, {}))).toEqual({
      endpoint: fromWords,
      input: { prompt: characterPrompt(character), ...settings },
    });
  });

  it("draws a page with no character from words alone, with the page's prompt", async () => {
    expect(await sent((adapter) => adapter.pagePicture(page, {}))).toEqual({
      endpoint: fromWords,
      input: { prompt: pagePrompt(page), ...settings },
    });
  });

  it("goes by the characters' pictures, in their order", async () => {
    expect(await sent((adapter) => adapter.pagePicture(withCharacters, {}))).toEqual({
      endpoint: fromPictures,
      input: { prompt: pagePrompt(withCharacters), ...settings, image_urls: [address("ruth"), address("boaz")] },
    });
  });

  it("draws the cover with the cover's prompt, with characters and without", async () => {
    expect(await sent((adapter) => adapter.coverArt(cover, {}))).toEqual({
      endpoint: fromWords,
      input: { prompt: coverPrompt(cover), ...settings },
    });
    expect(await sent((adapter) => adapter.coverArt({ ...cover, references }, {}))).toMatchObject({
      endpoint: fromPictures,
      input: { image_urls: [address("ruth"), address("boaz")] },
    });
  });

  it.each([
    ["a size", 2304, 1728],
    ["no size", null, null],
  ])("answers the picture with %s, and the service's request id", async (_case, width, height) => {
    const picture = { url: "https://files.example.com/made.jpg", mimeType: "image/jpeg", width, height };
    const { draw } = keeping(async () => drawn({ picture }));

    expect(await adapterOn(model, draw).pagePicture(page, {})).toMatchObject({
      output: picture,
      providerRequestId: "req_recorded_picture",
    });
  });

  it.each([
    ["http", "http://files.example.com/ruth.png?token=SECRET"],
    ["a file kept in memory", "memory:books/SECRET/ruth.png"],
    ["a sample file", "mock:sample/SECRET.png"],
  ])("sends nothing when a reference is %s, which the service cannot read", async (_case, url) => {
    const { draw, requests } = keeping();
    const input = { ...page, references: [references[0]!, { url, mimeType: "image/png" }] };
    const error = await adapterOn(model, draw)
      .pagePicture(input, {})
      .catch((thrown: unknown) => thrown as Error);

    expect(error).toMatchObject({ code: "provider_error", message: expect.stringContaining("real bucket") });
    expect((error as Error).message).not.toMatch(/SECRET|https?:|memory:|mock:/);
    expect(requests).toHaveLength(0);
  });

  /** A draw that never answers, and keeps the signal it was given. */
  const silent = () => keeping(() => new Promise<Drawn>(() => {}));

  it("gives up past the time allowed, and tells the draw", async () => {
    const { draw, requests } = silent();

    await expect(adapterOn(model, draw).pagePicture(page, { timeoutMs: 5 })).rejects.toMatchObject({
      code: "provider_timeout",
    });
    expect(requests[0]!.signal.aborted).toBe(true);
  });

  it("stops when the job ends, and tells the draw", async () => {
    const { draw, requests } = silent();
    const job = new AbortController();
    const work = adapterOn(model, draw).pagePicture(page, { signal: job.signal });
    const ended = expect(work).rejects.toMatchObject({ code: "job_ended" });
    expect(requests[0]!.signal.aborted).toBe(false);
    job.abort();

    await ended;
    expect(requests[0]!.signal.aborted).toBe(true);
  });

  it("has three minutes when no time is given", async () => {
    vi.useFakeTimers();
    try {
      const { draw, requests } = silent();
      const ended = expect(adapterOn(model, draw).pagePicture(page, {})).rejects.toMatchObject({
        code: "provider_timeout",
      });
      await vi.advanceTimersByTimeAsync(179_999);
      expect(requests[0]!.signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      await ended;
      expect(requests[0]!.signal.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the cost", () => {
  const unreported = () => keeping(async () => drawn({ costUsd: null }));

  it("of flux-3 is its list price, whatever the service says", async () => {
    for (const { draw } of [keeping(), unreported()]) {
      expect((await adapterOn("flux-3", draw).pagePicture(page, {})).costUsd).toBe(PRICE);
    }
  });

  it("of nano-banana-3 is what the service reports", async () => {
    expect((await adapterOn("nano-banana-3", keeping().draw).pagePicture(page, {})).costUsd).toBe(REPORTED);
  });

  it("of nano-banana-3 is never taken for nothing when none is reported", async () => {
    await expect(adapterOn("nano-banana-3", unreported().draw).pagePicture(page, {})).rejects.toMatchObject({
      code: "invalid_output",
    });
  });
});

describe("with no list price filled in", () => {
  const prices = { "flux-3": null };

  it("flux-3 is not built, and says where to fill it in", () => {
    expect(() => createPicture(keeping().draw, "flux-3", prices)).toThrow(
      "The list price in fal-image/models.ts is not filled in",
    );
    expect(() => createPicture(keeping().draw, "flux-3", prices)).toThrow(
      expect.objectContaining({ code: "provider_error", retryable: false }),
    );
  });

  it("nano-banana-3 needs none", () => {
    expect(createPicture(keeping().draw, "nano-banana-3", prices).model).toBe("nano-banana-3");
  });
});
