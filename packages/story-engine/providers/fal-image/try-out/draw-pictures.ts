// Tries the real pictures and writes them into a folder, to look at. It makes real calls that cost
// money. From the repo root:
//   npx tsx --env-file=apps/creator/.env.local packages/story-engine/providers/fal-image/try-out/draw-pictures.ts <folder> [model] [--samples]
// By default: two books' pages and Jesus both ways. With --samples: only the picture of each style
// for Create, to be put in apps/creator/public/styles by hand. No database and no file store: a
// character's picture is given to the next call by the service's own address, which lives an hour.
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { anthropicApiKey, falKey } from "@swistory/shared/env";
import { PICTURE_STYLES, type MadeFile, type NamedPicture, type PictureStyle, type StoryKind } from "../../../contract";
import { DownloadError } from "../../../export/errors";
import { openPicture, type Picture } from "../../../export/pictures";
import type { Adapter, CallResult } from "../../adapter";
import type { Ask } from "../../anthropic/ask";
import { createAsk } from "../../anthropic/client";
import { costOf } from "../../anthropic/models";
import { createPictureCheck } from "../../anthropic/picture-check";
import { ProviderError } from "../../errors";
import { readMadeFile } from "../../made-file";
import { createDraw } from "../client";
import type { Draw } from "../draw";
import { FLUX_3_USD_PER_PICTURE, isFalModel, type FalModel } from "../models";
import { createPicture } from "../picture";
import { AGE_BAND, BOOK_STYLES, CHARACTERS, COVER, JESUS, PAGES, SAMPLE_SCENE } from "./scenes";

type Options = {
  folder: string;
  draw: Draw;
  ask: Ask;
  model: FalModel;
  samples: boolean;
  say: (line: string) => void;
  prices?: { "flux-3": number | null };
};

/** One picture to make. `stem` is its file's name without the ending. */
type Job = {
  stem: string;
  draw: () => Promise<CallResult<MadeFile>>;
  /** For a character, whose picture the later jobs are given. */
  keep?: (made: MadeFile) => void;
};

const dollars = (usd: number) => `$${usd.toFixed(4)}`;
const since = (start: number) => `${((performance.now() - start) / 1000).toFixed(1)} s`;

type Who = { name: string; description: string };
type Page = { name: string; scene: string };

/** A book's characters, then its pages and cover, which are given the characters that were made. */
function bookJobs(
  picture: Adapter<"picture">,
  book: { styleId: PictureStyle; kind: StoryKind; jesus?: "face" | "no-face" },
  characters: { stem: string; who: Who }[],
  pages: { stem: string; page: Page }[],
  cover?: { stem: string; scene: string; titlePosition: "top" | "bottom" },
): Job[] {
  const references: NamedPicture[] = [];
  const { styleId, kind, jesus } = book;
  const scene = (text: string) => ({ scene: text, styleId, kind, jesus, ageBand: AGE_BAND, references: [...references] });
  const jobs: Job[] = [
    ...characters.map(({ stem, who }) => ({
      stem,
      draw: () => picture.characterReference({ character: who, styleId, kind, jesus }, {}),
      keep: ({ url, mimeType }: MadeFile) => void references.push({ url, mimeType, ...who }),
    })),
    ...pages.map(({ stem, page }) => ({ stem, draw: () => picture.pagePicture(scene(page.scene), {}) })),
  ];
  if (cover) {
    const { stem, titlePosition } = cover;
    jobs.push({ stem, draw: () => picture.coverArt({ ...scene(cover.scene), titlePosition }, {}) });
  }
  return jobs;
}

function bookAndJesusJobs(picture: Adapter<"picture">): Job[] {
  const books = BOOK_STYLES.flatMap((styleId) =>
    bookJobs(
      picture,
      { styleId, kind: "character" },
      CHARACTERS.map((who) => ({ stem: `${styleId}-${who.name.toLowerCase()}`, who })),
      PAGES.map((page) => ({ stem: `${styleId}-page-${page.name}`, page })),
      { stem: `${styleId}-cover`, ...COVER },
    ),
  );
  const jesus = (["face", "no-face"] as const).flatMap((choice) =>
    bookJobs(
      picture,
      { styleId: BOOK_STYLES[0]!, kind: "bible", jesus: choice },
      [{ stem: `jesus-${choice}-character`, who: JESUS.character }],
      [{ stem: `jesus-${choice}-page`, page: JESUS.page }],
    ),
  );
  return [...books, ...jesus];
}

const sampleJobs = (picture: Adapter<"picture">): Job[] =>
  PICTURE_STYLES.map(({ id }) => ({
    stem: id,
    draw: () => picture.pagePicture({ scene: SAMPLE_SCENE, styleId: id, ageBand: AGE_BAND, references: [] }, {}),
  }));

const SAMPLE = { width: 640, height: 480 };

/** Scaled to fill the tile, with what is over cut off both sides, so nothing is squeezed. */
function toSample({ image, width, height }: Picture): Promise<Uint8Array> {
  const scale = Math.max(SAMPLE.width / width, SAMPLE.height / height);
  const cut = { width: SAMPLE.width / scale, height: SAMPLE.height / scale };
  const canvas = createCanvas(SAMPLE.width, SAMPLE.height);
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    (width - cut.width) / 2,
    (height - cut.height) / 2,
    cut.width,
    cut.height,
    0,
    0,
    SAMPLE.width,
    SAMPLE.height,
  );
  return canvas.encode("webp", 85);
}

const endingOf = (mimeType: string) => (mimeType === "image/jpeg" ? "jpg" : (mimeType.split("/")[1] ?? "img"));

/** A file of an earlier run that this one would write over. It was paid for. */
class AlreadyThere extends Error {}

/**
 * Draws, writes, and checks each picture. A `provider_error` is a bad key or setting, which would
 * fail every picture, so it is thrown on; any other failure is said and the next picture is made.
 * Nothing is asked when one of the files is already there.
 */
export async function drawPictures(options: Options): Promise<{ costUsd: number }> {
  const { folder, draw, ask, model, samples, say } = options;
  const prices = options.prices ?? { "flux-3": FLUX_3_USD_PER_PICTURE };
  let costUsd = 0;

  // Counted at each call to the service, so that a paid call is counted however its method ends.
  const countedDraw: Draw = async (request) => {
    const start = performance.now();
    const drawn = await draw(request);
    const cost = model === "flux-3" ? prices[model] : drawn.costUsd;
    costUsd += cost ?? 0;
    say(`  drawn in ${since(start)}, ${cost === null ? "no cost reported" : dollars(cost)}`);
    return drawn;
  };
  const countedAsk: Ask = async (request) => {
    const reply = await ask(request);
    costUsd += costOf(request.model, reply.usage);
    return reply;
  };

  let picture: Adapter<"picture">;
  try {
    picture = createPicture(countedDraw, model, prices);
  } catch (error) {
    if (error instanceof ProviderError) say(`${error.code}: ${error.message}`);
    throw error;
  }
  const check = createPictureCheck(countedAsk, "claude-haiku-5-5");
  const jobs = samples ? sampleJobs(picture) : bookAndJesusJobs(picture);

  await mkdir(folder, { recursive: true });
  const stems = new Set(jobs.map(({ stem }) => stem));
  const taken = (await readdir(folder)).find((name) => stems.has(name.split(".")[0]!));
  if (taken) throw new AlreadyThere(`${join(folder, taken)} is already there. Name another folder.`);

  const written = new Set<string>();
  const notSafe: string[] = [];
  /** Drawn, with no verdict yet: it must not pass for a checked one. */
  const notChecked = new Set<string>();

  /** One step of one picture. False when it failed and the run may go on. */
  async function attempt(work: () => Promise<void>): Promise<boolean> {
    const start = performance.now();
    try {
      await work();
      return true;
    } catch (error) {
      if (!(error instanceof ProviderError || error instanceof DownloadError)) throw error;
      const code = error instanceof ProviderError ? `${error.code}: ` : "";
      say(`  ${code}${error.message} (after ${since(start)})`);
      if (error instanceof ProviderError && error.code === "provider_error") throw error;
      return false;
    }
  }

  async function makeOne({ stem, draw: call, keep }: Job): Promise<void> {
    let made: MadeFile | undefined;
    await attempt(async () => {
      made = (await call()).output;
    });
    if (!made) return;
    const file = made;
    notChecked.add(stem);
    keep?.(file);

    await attempt(async () => {
      const bytes = await readMadeFile(file);
      const write = (name: string, content: Uint8Array) => writeFile(join(folder, name), content, { flag: "wx" });
      const ending = endingOf(file.mimeType);
      // It is paid for, so it is kept before anything is made of it.
      if (!samples) {
        await write(`${stem}.${ending}`, bytes);
        written.add(stem);
      }
      let opened: Picture;
      try {
        opened = await openPicture(bytes, stem);
      } catch (error) {
        // Not under a sample's name: it is not one that can be put in place.
        if (samples) await write(`${stem}.unreadable.${ending}`, bytes);
        throw error;
      }
      const name = `${stem}.${samples ? "webp" : ending}`;
      if (samples) {
        await write(name, await toSample(opened));
        written.add(stem);
      }
      say(`  ${opened.width} x ${opened.height} pixels, ${name}`);
    });

    await attempt(async () => {
      const start = performance.now();
      const before = costUsd;
      const { output } = await check.check({ picture: { url: file.url, mimeType: file.mimeType } }, {});
      notChecked.delete(stem);
      if (!output.safe) notSafe.push(stem);
      const verdict = output.safe ? "safe" : ["NOT SAFE", ...output.reasons].join(". ");
      say(`  check: ${verdict} in ${since(start)}, ${dollars(costUsd - before)}`);
    });
  }

  try {
    for (const [index, job] of jobs.entries()) {
      say(`${index + 1}/${jobs.length} ${job.stem}`);
      await makeOne(job);
    }
  } finally {
    const missing = jobs.map(({ stem }) => stem).filter((stem) => !written.has(stem));
    if (missing.length > 0) say(`Missing: ${missing.join(", ")}`);
    if (notSafe.length > 0) say(`Not safe: ${notSafe.join(", ")}`);
    if (notChecked.size > 0) say(`Not checked: ${[...notChecked].join(", ")}`);
    say(
      `Total: ${dollars(costUsd)}. A draw that failed or timed out may still have been paid for and is not counted: ` +
        "look at the service's own page of spending.",
    );
  }
  return { costUsd };
}

/** The folder and what to draw, or null when the help is wanted: a run costs money, so no guessing. */
export function readArguments(args: string[]): { folder: string; model: FalModel; samples: boolean } | null {
  const [folder, ...rest] = args;
  // A model's name where the folder goes means the folder was forgotten.
  if (!folder || folder.startsWith("-") || isFalModel(folder)) return null;
  const others = rest.filter((arg) => arg !== "--samples");
  const [model = "flux-3", ...more] = others;
  if (!isFalModel(model) || more.length > 0 || rest.length - others.length > 1) return null;
  return { folder, model, samples: rest.length > others.length };
}

async function run(args: string[]) {
  const read = readArguments(args);
  if (!read) {
    console.error("This makes real, paid calls. Say which folder to write into, the model if not flux-3,");
    console.error("and --samples for only the picture of each style:");
    console.error(
      "  npx tsx --env-file=apps/creator/.env.local packages/story-engine/providers/fal-image/try-out/draw-pictures.ts <folder> [model] [--samples]",
    );
    process.exitCode = 1;
    return;
  }
  // Asked before anything is drawn: without it the first picture would be paid for and not checked.
  if (!anthropicApiKey()) {
    console.error("ANTHROPIC_API_KEY is not set");
    process.exitCode = 1;
    return;
  }
  const draw = createDraw({ apiKey: () => falKey() });
  const ask = createAsk({ apiKey: () => anthropicApiKey() });
  const { folder, model, samples } = read;
  try {
    await drawPictures({ folder: resolve(folder), draw, ask, model, samples, say: console.log });
  } catch (error) {
    if (error instanceof AlreadyThere) console.error(error.message);
    // A ProviderError is already said. Anything else is a fault of this script.
    else if (!(error instanceof ProviderError)) throw error;
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run(process.argv.slice(2));
