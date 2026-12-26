import { createCanvas, GlobalFonts, type SKRSContext2D } from "@napi-rs/canvas";
import type { TitlePosition } from "../contract";
import { FONT_FILES } from "./fonts/font-files";
import { drawableLine } from "./letters";
import { breakLines, evenLines, firstThatFits } from "./lines";
import { openPicture, PNG, toPng } from "./pictures";

const TITLE_FONT = "swiStories Title";
const WORDS_FONT = "swiStories Words";

/** Letters are measured and drawn at this size and scaled, so what is measured is what is drawn at any size. */
const DRAWN_AT = 100;

// Parts of the picture's height, but the safe edge, which is also a part of its width at the sides.
const SAFE_EDGE = 0.05;
/** Smooth letters spill up to a pixel past their outline. On very small art a whole pixel would be too much room. */
const roomInside = (length: number) => length * SAFE_EDGE + Math.min(1, length * 0.02);
const LARGEST = 0.13;
const SMALLEST_IN_FEW_LINES = 0.04;
/** The safe edge, the letters, and a fade of about 15% make half of the picture, so the other half stays as it was. */
const MOST_HEIGHT = 0.3;
const LONGEST_FADE = 0.28;

const FEW_LINES = 3;

// Parts of the title's size.
const LINE_HEIGHT = 1.05;
const REFERENCE_SIZE = 0.45;
const REFERENCE_GAP = 0.28;
const SHADOW_BLUR = 0.12;

/** In pixels. Only art far smaller than a real cover gets such letters. */
const TOO_SMALL_TO_READ = 8;

/** White letters on white art under this much black are 3 to 1, enough for large letters. More looks heavy on a pale sky. */
const SHADE = 0.42;

/** The ink of a line around the point it is drawn from, which is not the font's box. */
type Ink = { left: number; right: number; above: number; below: number };
type PlacedLine = { text: string; font: string; size: number; ink: Ink; baseline: number };
type Block = { lines: PlacedLine[]; height: number };

function addFonts() {
  if (GlobalFonts.has(TITLE_FONT)) return;
  GlobalFonts.register(Buffer.from(FONT_FILES.title, "base64"), TITLE_FONT);
  GlobalFonts.register(Buffer.from(FONT_FILES.wordsBold, "base64"), WORDS_FONT);
}

function inkOf(context: SKRSContext2D, font: string, text: string): Ink {
  context.font = `700 ${DRAWN_AT}px "${font}"`;
  const measured = context.measureText(text);
  return {
    left: measured.actualBoundingBoxLeft / DRAWN_AT,
    right: measured.actualBoundingBoxRight / DRAWN_AT,
    above: measured.actualBoundingBoxAscent / DRAWN_AT,
    below: measured.actualBoundingBoxDescent / DRAWN_AT,
  };
}

const widthOf = (ink: Ink) => ink.left + ink.right;

/** The title's lines at this size and the reference under them, their ink starting at 0. */
function stack(context: SKRSContext2D, titleLines: string[], reference: string, size: number, width: number): Block {
  const lines: PlacedLine[] = titleLines.map((text, index) => ({
    text,
    font: TITLE_FONT,
    size,
    ink: inkOf(context, TITLE_FONT, text),
    baseline: index * LINE_HEIGHT * size,
  }));
  const top = Math.min(0, ...lines.map((line) => line.baseline - line.ink.above * size));
  for (const line of lines) line.baseline -= top;
  let height = Math.max(0, ...lines.map((line) => line.baseline + line.ink.below * size));

  if (reference) {
    const ink = inkOf(context, WORDS_FONT, reference);
    const referenceSize = Math.min(size * REFERENCE_SIZE, width / widthOf(ink));
    const gap = lines.length ? size * REFERENCE_GAP : 0;
    const baseline = height + gap + ink.above * referenceSize;
    lines.push({ text: reference, font: WORDS_FONT, size: referenceSize, ink, baseline });
    height = baseline + ink.below * referenceSize;
  }
  return { lines, height };
}

/** The largest block that fits: on one to three lines if the title can still be read so, else on as many as it needs. */
function fitBlock(context: SKRSContext2D, title: string, reference: string, width: number, height: number): Block {
  const start = height * LARGEST;
  const smallest = height * SMALLEST_IN_FEW_LINES;
  const mostHeight = height * MOST_HEIGHT;

  // The search asks for the same words at every size.
  const widths = new Map<string, number>();
  const layOut = (size: number) => {
    const measure = (text: string) => {
      const known = widths.get(text) ?? widthOf(inkOf(context, TITLE_FONT, text));
      widths.set(text, known);
      return known * size;
    };
    const { brokeWord } = breakLines(title, width, measure);
    const titleLines = title ? evenLines(title, width, measure) : [];
    const block = stack(context, titleLines, reference, size, width);
    return { fits: block.height <= mostHeight, brokeWord, result: block, few: titleLines.length <= FEW_LINES };
  };

  const onFewLines = firstThatFits(
    start,
    (size) => {
      const tried = layOut(size);
      // Under the smallest size anything will do: it only ends the search.
      return { ...tried, fits: size < smallest || (tried.fits && tried.few) };
    },
    smallest,
  );
  return onFewLines.size >= smallest ? onFewLines.result : firstThatFits(start, layOut, smallest).result;
}

/** Black, even behind the letters, then fading softly into the picture. `letters` is how far in they reach. */
function drawShade(context: SKRSContext2D, position: TitlePosition, letters: number) {
  const { width, height } = context.canvas;
  const fade = Math.min(height * LONGEST_FADE, height / 2 - letters);
  context.fillStyle = "black";
  // Row by row: a gradient would need colours with their own strength, and only plain names are written here.
  for (let row = 0; row < Math.floor(height / 2); row += 1) {
    const left = Math.min(1, Math.max(0, 1 - (row - letters) / fade));
    context.globalAlpha = SHADE * left * left * (3 - 2 * left);
    context.fillRect(0, position === "top" ? row : height - 1 - row, width, 1);
  }
  context.globalAlpha = 1;
}

function drawLines(context: SKRSContext2D, lines: PlacedLine[], top: number, titleSize: number) {
  const { width, height } = context.canvas;
  // Letters this small are drawn on whole pixels, up to two past what was measured. Nobody can read them anyway.
  if (titleSize < TOO_SMALL_TO_READ) {
    context.beginPath();
    context.rect(width * SAFE_EDGE, height * SAFE_EDGE, width * (1 - 2 * SAFE_EDGE), height * (1 - 2 * SAFE_EDGE));
    context.clip();
  }
  context.fillStyle = "white";
  context.shadowColor = "black";
  context.shadowBlur = titleSize * SHADOW_BLUR;
  for (const { text, font, size, ink, baseline } of lines) {
    const scale = size / DRAWN_AT;
    context.save();
    context.translate((width - widthOf(ink) * size) / 2 + ink.left * size, top + baseline);
    context.scale(scale, scale);
    context.font = `700 ${DRAWN_AT}px "${font}"`;
    context.fillText(text, 0, 0);
    context.restore();
  }
}

/** The art with the title, and the reference if there is one, drawn on it: what the cover screen shows and prints. */
export async function drawCoverTitle(cover: {
  art: Uint8Array;
  title: string;
  reference: string | null;
  position: TitlePosition;
}): Promise<{ bytes: Uint8Array; mimeType: "image/png"; width: number; height: number }> {
  const art = await openPicture(cover.art, "the cover");
  const { width, height } = art;
  const title = drawableLine(cover.title);
  const reference = drawableLine(cover.reference ?? "");
  // Nothing our fonts can draw: the art as it is.
  if (!title && !reference) return { bytes: await toPng(art), mimeType: PNG, width, height };

  addFonts();
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.lang = "en";
  context.drawImage(art.image, 0, 0);

  const edge = roomInside(height);
  const block = fitBlock(context, title, reference, width - 2 * roomInside(width), height);
  drawShade(context, cover.position, edge + block.height);
  drawLines(context, block.lines, cover.position === "top" ? edge : height - edge - block.height, block.lines[0]!.size);
  return { bytes: await canvas.encode("png"), mimeType: PNG, width, height };
}
