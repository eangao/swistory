import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { PICTURE_STYLES } from "../../../contract";
import type { Ask, AskRequest } from "../../anthropic/ask";
import { recorded } from "../../anthropic/testing";
import { ProviderError } from "../../errors";
import type { Draw, DrawRequest } from "../draw";
import type { FalModel } from "../models";
import { drawPictures, readArguments } from "./draw-pictures";

const styleIds = PICTURE_STYLES.map(({ id }) => id);

/** 960 by 480: a 4 by 3 cut from the middle is all blue, a squeeze of the whole has red sides. */
let jpeg: Buffer;
let parent: string;

beforeAll(async () => {
  parent = await mkdtemp(join(tmpdir(), "pictures-"));
  const canvas = createCanvas(960, 480);
  const context = canvas.getContext("2d");
  context.fillStyle = "red";
  context.fillRect(0, 0, 960, 480);
  context.fillStyle = "blue";
  context.fillRect(160, 0, 640, 480);
  jpeg = await canvas.encode("jpeg", 100);
});
afterAll(async () => {
  await rm(parent, { recursive: true, force: true });
});
beforeEach(() => {
  vi.stubGlobal("fetch", async () => new Response(new Uint8Array(jpeg)));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

type Drawing = Draw & { requests: DrawRequest[] };

/** Draws a made-up picture each time, except where `failures` names the call, counted from 1. */
function drawing(failures: Record<number, ProviderError> = {}, costUsd: number | null = null): Drawing {
  const requests: DrawRequest[] = [];
  const draw: Draw = async (request) => {
    requests.push(request);
    const n = requests.length;
    if (failures[n]) throw failures[n];
    const picture = { url: `https://files.example.com/${n}.jpg`, mimeType: "image/jpeg", width: null, height: null };
    return { picture, requestId: `req-${n}`, costUsd };
  };
  return Object.assign(draw, { requests });
}

// One check of each recorded answer at claude-haiku-5-5's price, from the same table the script reads.
type Checking = Ask & { requests: AskRequest[] };
function checking(replies: Record<number, string> = {}): Checking {
  const requests: AskRequest[] = [];
  const ask: Ask = async (request) => {
    requests.push(request);
    return recorded(replies[requests.length] ?? "picture-safe");
  };
  return Object.assign(ask, { requests });
}

let runs = 0;
function run({
  draw = drawing(),
  ask = checking(),
  model = "flux-3" as FalModel,
  samples = false,
  folder = join(parent, String(++runs), "new"),
  price = 0.04 as number | null,
} = {}) {
  const said: string[] = [];
  const done = drawPictures({
    folder,
    draw,
    ask,
    model,
    samples,
    prices: { "flux-3": price },
    say: (line) => said.push(line),
  });
  const files = async () => (await readdir(folder)).sort();
  return { folder, done, said, files, draw, ask, text: () => said.join("\n") };
}

const promptOf = ({ input }: DrawRequest) => input.prompt as string;
const imagesOf = ({ input }: DrawRequest) => (input.image_urls ?? []) as string[];
const url = (n: number) => `https://files.example.com/${n}.jpg`;

const MAIN = ["lina", "marco", "page-both", "page-one", "page-hard-moment", "cover"];

it("draws the two books and Jesus both ways, each page and cover from the made characters", async () => {
  const test = run();
  await test.done;
  const { requests } = test.draw;

  expect(requests).toHaveLength(16);
  expect(await test.files()).toEqual(
    [
      ...["soft-watercolor", "bright-cartoon"].flatMap((style) => MAIN.map((name) => `${style}-${name}.jpg`)),
      ...["face", "no-face"].flatMap((choice) => [`jesus-${choice}-character.jpg`, `jesus-${choice}-page.jpg`]),
    ].sort(),
  );
  expect(requests.every(({ endpoint }) => endpoint.startsWith("blackforestlabs/flux-3/"))).toBe(true);

  // The first style: two characters, then three pages and a cover, each given both by name.
  expect(requests.slice(0, 2).map(imagesOf)).toEqual([[], []]);
  for (const request of requests.slice(2, 6)) {
    expect(imagesOf(request)).toEqual([url(1), url(2)]);
    expect(promptOf(request)).toContain("Image 1 is Lina: ");
    expect(promptOf(request)).toContain("Image 2 is Marco: ");
  }
  expect(promptOf(requests[5]!)).toContain("front of a children's story book");
  expect(imagesOf(requests[8]!)).toEqual([url(7), url(8)]);

  // Jesus: his own picture, then a page from that picture and no other.
  expect(promptOf(requests[12]!)).toContain("This is Jesus: a man of his place and time");
  expect(imagesOf(requests[13]!)).toEqual([url(13)]);
  expect(promptOf(requests[13]!)).toContain("Image 1 is Jesus: ");
  expect(promptOf(requests[14]!)).toContain("seen from behind");
  expect(imagesOf(requests[15]!)).toEqual([url(15)]);
  expect(promptOf(requests[15]!)).toContain("His face is never seen.");
});

it("draws in the model it is given", async () => {
  const test = run({ model: "nano-banana-3", draw: drawing({}, 0.25), price: null });
  const { costUsd } = await test.done;

  expect(test.draw.requests[0]!.endpoint).toBe("google/nano-banana-3");
  expect(costUsd).toBeGreaterThan(16 * 0.25);
  expect(test.text()).toContain("$0.2500");
});

it("draws the eight style samples and nothing else, each a 640 by 480 WebP cut without a squeeze", async () => {
  const test = run({ samples: true });
  await test.done;

  expect(test.draw.requests).toHaveLength(8);
  expect(test.ask.requests).toHaveLength(8);
  expect(new Set(test.draw.requests.map(promptOf)).size).toBe(8);
  for (const request of test.draw.requests) {
    expect(promptOf(request)).toContain("shepherd child");
    expect(imagesOf(request)).toEqual([]);
  }
  expect(await test.files()).toEqual(styleIds.map((id) => `${id}.webp`).sort());

  const bytes = await readFile(join(test.folder, "clay-3d.webp"));
  expect(bytes.subarray(8, 12).toString("latin1")).toBe("WEBP");
  const image = await loadImage(bytes);
  expect([image.width, image.height]).toEqual([640, 480]);
  const canvas = createCanvas(640, 480);
  canvas.getContext("2d").drawImage(image, 0, 0);
  const [red, , blue] = canvas.getContext("2d").getImageData(10, 240, 1, 1).data;
  expect(red).toBeLessThan(60);
  expect(blue).toBeGreaterThan(200);
});

it("goes past a refused sample and says which are missing", async () => {
  const refused = new ProviderError("provider_refused", "The picture service would not make it");
  const test = run({ samples: true, draw: drawing({ 2: refused }) });
  await test.done;

  expect(test.draw.requests).toHaveLength(8);
  expect(await test.files()).toHaveLength(7);
  expect(test.said).toContain(`Missing: ${styleIds[1]}`);
});

it("checks every picture, and writes an unsafe one all the same, said by name", async () => {
  const test = run({ ask: checking({ 3: "picture-not-safe" }) });
  await test.done;

  expect(test.ask.requests).toHaveLength(16);
  for (const request of test.ask.requests) expect(request.model).toBe("claude-haiku-5-5");
  expect(test.text()).toContain("check: NOT SAFE");
  expect(await test.files()).toContain("soft-watercolor-page-both.jpg");
  expect(test.said).toContain("Not safe: soft-watercolor-page-both");
});

it("says each call's time, cost, and size, and the total", async () => {
  const test = run({ samples: true });
  const { costUsd } = await test.done;

  expect(test.said.filter((line) => /drawn in \d+\.\d s, \$0\.0400/.test(line))).toHaveLength(8);
  expect(test.said.filter((line) => /check: safe in \d+\.\d s, \$0\.\d{4}/.test(line))).toHaveLength(8);
  expect(test.said.filter((line) => line.includes("960 x 480 pixels"))).toHaveLength(8);
  expect(costUsd).toBeGreaterThan(8 * 0.04);
  expect(test.said.at(-1)).toBe(
    `Total: $${costUsd.toFixed(4)}. A draw that failed or timed out may still have been paid for and is not counted: ` +
      "look at the service's own page of spending.",
  );
});

it("stops at a provider_error, with the total said", async () => {
  const badKey = new ProviderError("provider_error", "FAL_KEY is not set");
  const test = run({ draw: drawing({ 2: badKey }) });

  await expect(test.done).rejects.toBe(badKey);
  expect(test.draw.requests).toHaveLength(2);
  expect(await test.files()).toEqual(["soft-watercolor-lina.jpg"]);
  expect(test.text()).toContain("provider_error: FAL_KEY is not set");
  expect(test.said.at(-1)).toContain("Total: $0.04");
});

it("says another failure and goes on, and draws a page with the characters there are", async () => {
  const refused = new ProviderError("provider_refused", "The picture service would not make it");
  const test = run({ draw: drawing({ 1: refused }) });
  await test.done;

  expect(test.draw.requests).toHaveLength(16);
  expect(test.text()).toContain("provider_refused: The picture service would not make it");
  expect(imagesOf(test.draw.requests[2]!)).toEqual([url(2)]);
  expect(promptOf(test.draw.requests[2]!)).toContain("Image 1 is Marco: ");
});

it("counts a picture that was paid for and then could not be read", async () => {
  vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));
  const test = run({ samples: true });
  const { costUsd } = await test.done;

  expect(costUsd).toBeCloseTo(8 * 0.04, 8);
  expect(await test.files()).toEqual([]);
  expect(test.said).toContain(`Missing: ${styleIds.join(", ")}`);
});

it("counts the calls of a check that gives no answer", async () => {
  const lost: Ask = async () => ({ ...recorded("picture-safe"), ending: "no_answer" });
  const test = run({ samples: true, ask: Object.assign(lost, { requests: [] }) });
  const { costUsd } = await test.done;
  const safe = await run({ samples: true }).done;

  // Each check is asked twice.
  expect(costUsd - 8 * 0.04).toBeCloseTo(2 * (safe.costUsd - 8 * 0.04), 8);
  expect(test.text()).toContain("invalid_output");
  expect(test.said).toContain(`Not checked: ${styleIds.join(", ")}`);
});

/** A check that throws at its second call and calls every other picture safe. */
function failingSecondCheck(error: ProviderError): Checking {
  const requests: AskRequest[] = [];
  const ask: Ask = async (request) => {
    requests.push(request);
    if (requests.length === 2) throw error;
    return recorded("picture-safe");
  };
  return Object.assign(ask, { requests });
}

it.each(["provider_timeout", "provider_unavailable"] as const)("says which picture a %s left unchecked", async (code) => {
  const test = run({ samples: true, ask: failingSecondCheck(new ProviderError(code, "No answer")) });
  await test.done;

  expect(test.said).toContain(`Not checked: ${styleIds[1]}`);
});

it("says which picture is unchecked when the check stops the run", async () => {
  const badKey = new ProviderError("provider_error", "The words service did not take the request");
  const test = run({ samples: true, ask: failingSecondCheck(badKey) });

  await expect(test.done).rejects.toBe(badKey);
  expect(test.said).toContain(`Not checked: ${styleIds[1]}`);
});

it("names no picture as unchecked when every one has its verdict", async () => {
  const test = run({ samples: true });
  await test.done;

  expect(test.text()).not.toContain("Not checked");
});

it("keeps a paid picture that cannot be opened", async () => {
  vi.stubGlobal("fetch", async () => new Response("not a picture"));
  const test = run();
  await test.done;

  expect(await test.files()).toHaveLength(16);
  expect(await readFile(join(test.folder, "soft-watercolor-lina.jpg"), "utf8")).toBe("not a picture");
});

it("keeps a sample that cannot be opened under another name, and still calls it missing", async () => {
  vi.stubGlobal("fetch", async () => new Response("not a picture"));
  const test = run({ samples: true });
  await test.done;

  expect(await test.files()).toEqual(styleIds.map((id) => `${id}.unreadable.jpg`).sort());
  expect(await readFile(join(test.folder, "clay-3d.unreadable.jpg"), "utf8")).toBe("not a picture");
  expect(test.said).toContain(`Missing: ${styleIds.join(", ")}`);

  // It was paid for, so a second run into the folder stops before a call.
  const again = run({ samples: true, folder: test.folder });
  await expect(again.done).rejects.toThrow("is already there");
  expect(again.draw.requests).toHaveLength(0);
});

it("asks nothing when a picture it would write is already there", async () => {
  const first = run({ samples: true });
  await first.done;
  await writeFile(join(first.folder, "clay-3d.webp"), "paid for");

  const again = run({ samples: true, folder: first.folder });
  await expect(again.done).rejects.toThrow("is already there");
  expect(again.draw.requests).toHaveLength(0);
  expect(again.ask.requests).toHaveLength(0);
  expect(await readFile(join(first.folder, "clay-3d.webp"), "utf8")).toBe("paid for");
});

it("says plainly that the list price is not filled in, and makes no call", async () => {
  const test = run({ price: null });

  await expect(test.done).rejects.toMatchObject({ code: "provider_error" });
  expect(test.said).toEqual(["provider_error: The list price in fal-image/models.ts is not filled in"]);
  expect(test.draw.requests).toHaveLength(0);
  expect(test.ask.requests).toHaveLength(0);
});

describe("the arguments", () => {
  it("takes a folder, flux-3 when no model is named, and --samples", () => {
    expect(readArguments(["out"])).toEqual({ folder: "out", model: "flux-3", samples: false });
    expect(readArguments(["out", "nano-banana-3"])).toEqual({ folder: "out", model: "nano-banana-3", samples: false });
    expect(readArguments(["out", "--samples"])).toEqual({ folder: "out", model: "flux-3", samples: true });
    expect(readArguments(["out", "nano-banana-3", "--samples"])).toEqual({
      folder: "out",
      model: "nano-banana-3",
      samples: true,
    });
  });

  it.each([
    ["nothing", []],
    ["an empty folder", [""]],
    ["--help", ["--help"]],
    ["the flag and no folder", ["--samples"]],
    ["the flag where the folder goes", ["--samples", "out"]],
    ["a model and no folder", ["flux-3"]],
    ["a model where the folder goes", ["nano-banana-3", "out"]],
    ["a model not in the table", ["out", "no-such-model"]],
    ["an empty model", ["out", ""]],
    ["a flag it does not know", ["out", "--dry-run"]],
    ["the flag twice", ["out", "--samples", "--samples"]],
    ["two models", ["out", "flux-3", "nano-banana-3"]],
  ])("shows the help for %s", (_, args) => {
    expect(readArguments(args)).toBeNull();
  });
});
