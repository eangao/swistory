import { inflateSync } from "node:zlib";
import { createCanvas } from "@napi-rs/canvas";
import {
  getDocument,
  OPS,
  Util,
  VerbosityLevel,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";

// For tests: what is really in a PDF, read back with another program than the one that wrote it.

/** In millimetres from the top left corner of the sheet. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** One drawn line of words. The size is in points, the places in millimetres; `bottom` is what it stands on. */
export type Line = { text: string; font: string; size: number; left: number; right: number; bottom: number };

export type PdfPage = {
  number: number;
  /** In points. */
  width: number;
  height: number;
  lines: Line[];
  pictures: Box[];
  pdf: Uint8Array;
};

export type Pdf = {
  pages: PdfPage[];
  info: Record<string, unknown>;
  language: string | null;
  /** Every letter that can be read in the pages. */
  text: string;
};

const mm = (points: number) => (points * 25.4) / 72;

/** Dots per point when a page is drawn to look for ink. */
const DOTS = 2;

async function withPdf<T>(bytes: Uint8Array, read: (pdf: PDFDocumentProxy) => Promise<T>): Promise<T> {
  // It keeps the bytes it is given for itself, so it gets a copy.
  const loading = getDocument({
    data: Uint8Array.from(bytes),
    // Without it a font does not say its name.
    fontExtraProperties: true,
    verbosity: VerbosityLevel.ERRORS,
  });
  try {
    return await read(await loading.promise);
  } finally {
    await loading.destroy();
  }
}

async function linesOf(page: PDFPageProxy, height: number): Promise<Line[]> {
  const { items } = await page.getTextContent();
  const lines: Line[] = [];
  for (const item of items) {
    if (!("str" in item) || !item.str) continue;
    const [size, , , , x, y] = item.transform as [number, number, number, number, number, number];
    const { name: font } = page.commonObjs.get(item.fontName) as { name: string };
    const bottom = mm(height - y);
    const last = lines.at(-1);
    if (last && last.font === font && Math.abs(last.bottom - bottom) < 0.01) {
      last.text += item.str;
      last.right = mm(x + item.width);
    } else {
      lines.push({ text: item.str, font, size, left: mm(x), right: mm(x + item.width), bottom });
    }
  }
  return lines;
}

async function picturesOf(page: PDFPageProxy, height: number): Promise<Box[]> {
  const { fnArray, argsArray } = await page.getOperatorList();
  const pictures: Box[] = [];
  const saved: number[][] = [];
  let place = [1, 0, 0, 1, 0, 0];
  fnArray.forEach((operation, index) => {
    if (operation === OPS.save) saved.push(place);
    else if (operation === OPS.restore) place = saved.pop()!;
    else if (operation === OPS.transform) place = Util.transform(place, argsArray[index] as number[]);
    else if (operation === OPS.paintImageXObject) {
      // A picture is one by one, then stretched into place.
      const [across, , , up, x, y] = place as [number, number, number, number, number, number];
      const [bottom, top] = [height - y, height - y - up].sort((a, b) => b - a) as [number, number];
      pictures.push({ left: mm(x), right: mm(x + across), top: mm(top), bottom: mm(bottom) });
    }
  });
  return pictures;
}

export const readPdf = (bytes: Uint8Array): Promise<Pdf> =>
  withPdf(bytes, async (pdf) => {
    const pages: PdfPage[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      // The pictures first: that also loads the fonts, whose names the lines need.
      const pictures = await picturesOf(page, height);
      pages.push({ number, width, height, pictures, lines: await linesOf(page, height), pdf: bytes });
    }
    const { info } = await pdf.getMetadata();
    return {
      pages,
      info: info as Record<string, unknown>,
      language: (info as { Language?: string }).Language ?? null,
      text: pages.map(wordsOf).join(" "),
    };
  });

/** A page's words, with white space evened out. */
export const wordsOf = (page: PdfPage): string =>
  page.lines
    .map((line) => line.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

/** The box of everything that is not white when the page is drawn. */
export const inkBox = (page: PdfPage): Promise<Box> =>
  withPdf(page.pdf, async (pdf) => {
    const proxy = await pdf.getPage(page.number);
    const viewport = proxy.getViewport({ scale: DOTS });
    const width = Math.ceil(viewport.width);
    const height = Math.ceil(viewport.height);
    const canvas = createCanvas(width, height);
    // The types want a browser's canvas; this one draws the same.
    await proxy.render({ canvas: canvas as never, viewport }).promise;

    const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
    const ink = { left: width, top: height, right: 0, bottom: 0 };
    for (let at = 0; at < data.length; at += 4) {
      if (Math.min(data[at]!, data[at + 1]!, data[at + 2]!) > 240) continue;
      const x = (at / 4) % width;
      const y = Math.floor(at / 4 / width);
      ink.left = Math.min(ink.left, x);
      ink.right = Math.max(ink.right, x + 1);
      ink.top = Math.min(ink.top, y);
      ink.bottom = Math.max(ink.bottom, y + 1);
    }
    return {
      left: mm(ink.left / DOTS),
      top: mm(ink.top / DOTS),
      right: mm(ink.right / DOTS),
      bottom: mm(ink.bottom / DOTS),
    };
  });

/** The file with its packed streams opened, one letter to a byte, for looking for what must not be in it. */
export function openedPdf(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes);
  const parts = [raw.toString("latin1")];
  for (let at = raw.indexOf("stream\n"); at !== -1; at = raw.indexOf("stream\n", at + 1)) {
    // The end of a stream has the same letters.
    if (raw.subarray(at - 3, at).toString("latin1") === "end") continue;
    const end = raw.indexOf("\nendstream", at);
    try {
      parts.push(inflateSync(raw.subarray(at + 7, end)).toString("latin1"));
    } catch {
      // A picture is not packed this way. It is in the raw text already.
    }
  }
  return parts.join("\n");
}
