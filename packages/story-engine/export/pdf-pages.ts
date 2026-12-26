import type PDFDocument from "pdfkit";
import type { AgeBand } from "../contract";
import { FONT_FILES } from "./fonts/font-files";
import { drawableText } from "./letters";
import { breakLines, evenLines, firstThatFits, type Measure } from "./lines";

// The three layouts of the PDF. Every line and picture is put at an exact spot by us: left to itself
// PDFKit would break lines in other places than we measured, and add a page when it runs out of room.

export type Pdf = InstanceType<typeof PDFDocument>;
/** A JPEG, ready to print. */
export type PrintPicture = { bytes: Uint8Array; width: number; height: number };

const mm = (millimetres: number) => (millimetres * 72) / 25.4;

// Everything from here on is in points.
const SHEET = { width: mm(210), height: mm(297) };
const MARGIN = mm(12);
const WIDTH = SHEET.width - 2 * MARGIN;
const HEIGHT = SHEET.height - 2 * MARGIN;
const PICTURE_HEIGHT = mm(139.5);
const UNDER_PICTURE = mm(8);

const LINE_HEIGHT = 1.4;
/** A letter such as "j" reaches a little left of where it starts, so words start this much of their size further in. */
const OVERHANG = 0.06;
/** Down to this size a page is made smaller before a word is broken. */
const READABLE = 14;

const WORDS_SIZE: Record<AgeBand, number> = { "3-5": 28, "6-8": 22, "9-12": 18 };
const COVER_LINE_SIZE = 20;
const END_WORDS_SIZE = 20;
const NUMBER_SIZE = 14;
const OVER_NUMBER = mm(6);

const TITLE = Buffer.from(FONT_FILES.title, "base64");
const WORDS = Buffer.from(FONT_FILES.words, "base64");
const BOLD = Buffer.from(FONT_FILES.wordsBold, "base64");

/** PDFKit reads a font from its bytes, but the types of its options ask for a name. */
export const PDF_FONT = WORDS as unknown as string;

/**
 * No joined letters: a child reads each one, and some readers find or speak only the first letter
 * of a joined "fl". The types know only a list of features to add, not one to take away.
 */
const LETTERS_APART = { features: { liga: false } as unknown as [] };

/** One text in one look. Its size and the gap over it are what they are at scale 1. */
type Block = { text: string; font: Buffer; size: number; gap?: number; centred?: boolean; bullet?: boolean };
type PlacedLine = { text: string; font: Buffer; size: number; left: number; top: number };
type Placed = { lines: PlacedLine[]; height: number };

function measureIn(doc: Pdf, font: Buffer, size: number): Measure {
  return (text) => doc.font(font).fontSize(size).widthOfString(text, LETTERS_APART);
}

/** The blocks under each other from 0 down, with everything, also the gaps, at this scale. */
function stack(doc: Pdf, blocks: Block[], scale: number): Placed & { brokeWord: boolean } {
  const lines: PlacedLine[] = [];
  let height = 0;
  let brokeWord = false;

  blocks.forEach(({ text, font, size: fullSize, gap = 0, centred, bullet }, index) => {
    const size = fullSize * scale;
    const measure = measureIn(doc, font, size);
    const left = MARGIN + OVERHANG * size;
    const indent = bullet ? measure("• ") + size * 0.2 : 0;
    const width = WIDTH - 2 * OVERHANG * size - indent;

    if (index > 0) height += gap * scale;
    if (bullet) lines.push({ text: "•", font, size, left, top: height });
    const broken = breakLines(text, width, measure);
    brokeWord ||= broken.brokeWord;
    for (const line of centred ? evenLines(text, width, measure) : broken.lines) {
      const centring = centred ? (width - measure(line)) / 2 : 0;
      lines.push({ text: line, font, size, left: left + indent + centring, top: height });
      height += size * LINE_HEIGHT;
    }
  });
  return { lines, height, brokeWord };
}

/** A little under the height the blocks need at scale 1 if their words filled every line. It grows with the scale squared. */
function leastHeight(doc: Pdf, blocks: Block[]): number {
  const heights = blocks.map(({ text, font, size }) => {
    const measure = measureIn(doc, font, size);
    const width = text.split(/[ \u00A0\n]/).reduce((sum, word) => sum + measure(word), 0);
    return (width / WIDTH) * size * LINE_HEIGHT;
  });
  return 0.9 * heights.reduce((sum, height) => sum + height, 0);
}

/** All the blocks at the largest scale that fits this height. `wordsSize` is the size that has to stay readable. */
function fit(doc: Pdf, blocks: Block[], height: number, wordsSize: number): Placed {
  const least = leastHeight(doc, blocks);
  const layOut = (scale: number) => {
    // Breaking a very long word is slow, so it is not done at the many sizes that are far too large.
    if (least * scale ** 2 > height) return { fits: false, brokeWord: false, result: { lines: [], height: 0 } };
    const placed = stack(doc, blocks, scale);
    return { fits: placed.height <= height, brokeWord: placed.brokeWord, result: placed };
  };
  return firstThatFits<Placed>(1, layOut, READABLE / wordsSize).result;
}

function drawLines(doc: Pdf, lines: PlacedLine[], top: number) {
  doc.fillColor("black");
  for (const line of lines) {
    if (!line.text) continue;
    doc.font(line.font).fontSize(line.size);
    // The font's own box sits in the middle of the line's height.
    const inLine = (line.size * LINE_HEIGHT - doc.currentLineHeight()) / 2;
    doc.text(line.text, line.left, top + line.top + inLine, { lineBreak: false, ...LETTERS_APART });
  }
}

/** The picture's size in the picture box: its own shape, never cropped. */
function sizeInBox({ width, height }: PrintPicture) {
  const scale = Math.min(WIDTH / width, PICTURE_HEIGHT / height);
  return { width: width * scale, height: height * scale };
}

function drawPicture(doc: Pdf, picture: PrintPicture, top: number) {
  const size = sizeInBox(picture);
  doc.image(Buffer.from(picture.bytes), (SHEET.width - size.width) / 2, top, size);
}

/** The picture and its line, together in the middle of the sheet. */
export function drawCoverPage(doc: Pdf, titled: PrintPicture, coverLine: string) {
  doc.addPage();
  const { height } = sizeInBox(titled);
  const block = { text: coverLine, font: BOLD, size: COVER_LINE_SIZE, centred: true };
  const line = fit(doc, [block], HEIGHT - height - UNDER_PICTURE, COVER_LINE_SIZE);

  const top = (SHEET.height - height - UNDER_PICTURE - line.height) / 2;
  drawPicture(doc, titled, top);
  drawLines(doc, line.lines, top + height + UNDER_PICTURE);
}

export function drawStoryPage(
  doc: Pdf,
  picture: PrintPicture,
  page: { text: string; pageNumber: number; ageBand: AgeBand },
) {
  doc.addPage();
  drawPicture(doc, picture, MARGIN + (PICTURE_HEIGHT - sizeInBox(picture).height) / 2);

  const top = MARGIN + PICTURE_HEIGHT + UNDER_PICTURE;
  const bottom = SHEET.height - MARGIN;
  const size = WORDS_SIZE[page.ageBand];
  const words = fit(
    doc,
    [{ text: drawableText(page.text), font: WORDS, size }],
    bottom - NUMBER_SIZE - OVER_NUMBER - top,
    size,
  );
  drawLines(doc, words.lines, top);

  const number = String(page.pageNumber);
  const left = (SHEET.width - measureIn(doc, WORDS, NUMBER_SIZE)(number)) / 2;
  doc.text(number, left, bottom, { lineBreak: false, baseline: "alphabetic" });
}

export type EndPage = {
  /** Where a Bible story is from. Null for a character-building story. */
  from: string | null;
  /** `words` is null when the lookup did not find them. The reference is empty when our fonts have none of it. */
  verse: { words: string | null; reference: string } | null;
  questions: string[];
};

export function drawEndPage(doc: Pdf, { from, verse, questions }: EndPage) {
  const words = { font: WORDS, size: END_WORDS_SIZE };
  const blocks: Block[] = [{ text: "The End", font: TITLE, size: 56, centred: true }];

  if (from) blocks.push({ text: from, font: BOLD, size: 20, gap: 16 });
  if (verse) {
    const text = drawableText(verse.words ?? "");
    if (text) blocks.push({ ...words, text, gap: 16 });
    if (verse.reference) blocks.push({ text: verse.reference, font: BOLD, size: 18, gap: text ? 4 : 16 });
  }
  // A question with no letter our fonts have would be a bullet with nothing after it.
  const drawn = questions.map(drawableText).filter(Boolean);
  if (drawn.length) blocks.push({ text: "Talk about it", font: TITLE, size: 28, gap: 24 });
  for (const text of drawn) blocks.push({ ...words, text, gap: 8, bullet: true });

  doc.addPage();
  drawLines(doc, fit(doc, blocks, HEIGHT, END_WORDS_SIZE).lines, MARGIN);
}
