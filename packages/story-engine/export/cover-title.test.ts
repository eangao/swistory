import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { TitlePosition } from "../contract";
import { readSampleFile } from "../sample";
import { sampleBook } from "../sample/book";
import { drawCoverTitle } from "./cover-title";

const REFERENCE = "Luke 15:3-7";
const WORDS = "The Shepherd Who Walked All Night over the Hills and the Rivers to Find the One Little Lost Sheep and Carry It Back Home";
const WIDEST = "W".repeat(120);
const SIZES: [width: number, height: number][] = [
  [1024, 768],
  [768, 1024],
  [64, 48],
];
const POSITIONS: TitlePosition[] = ["top", "bottom"];

type Pixels = { data: Uint8ClampedArray; width: number; height: number };

const plain = (colour: "black" | "white", width = 1024, height = 768): Promise<Uint8Array> => {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = colour;
  context.fillRect(0, 0, width, height);
  return canvas.encode("png");
};

const sampleCover = async () => (await readSampleFile("sample/cover.png")).bytes;

async function pixelsOf(bytes: Uint8Array): Promise<Pixels> {
  const image = await loadImage(Buffer.from(bytes));
  const context = createCanvas(image.width, image.height).getContext("2d");
  context.drawImage(image, 0, 0);
  return { data: context.getImageData(0, 0, image.width, image.height).data, width: image.width, height: image.height };
}

const draw = async (art: Uint8Array, title: string, reference: string | null, position: TitlePosition = "top") =>
  pixelsOf((await drawCoverTitle({ art, title, reference, position })).bytes);

/** The rows where a pixel differs from the art. */
function changedRows(art: Pixels, drawn: Pixels): number[] {
  const across = art.width * 4;
  return Array.from({ length: art.height }, (_, row) => row).filter((row) => {
    const at = row * across;
    return !Buffer.from(art.data.slice(at, at + across)).equals(Buffer.from(drawn.data.slice(at, at + across)));
  });
}

/** Where the letters are, on black art: there neither the shade nor the shadow changes anything. */
function inkOf({ data, width, height }: Pixels) {
  const rows = new Set<number>();
  let left = width;
  let right = -1;
  for (let at = 0; at < data.length; at += 4) {
    if (!data[at]) continue;
    const x = (at / 4) % width;
    rows.add(Math.floor(at / 4 / width));
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  // Rows of letters with an empty row between them are two bands.
  const bands: { top: number; bottom: number }[] = [];
  for (let row = 0; row < height; row += 1) {
    if (!rows.has(row)) continue;
    const last = bands.at(-1);
    if (last?.bottom === row - 1) last.bottom = row;
    else bands.push({ top: row, bottom: row });
  }
  return { left, right, top: bands[0]!.top, bottom: bands.at(-1)!.bottom, bands };
}

describe("drawCoverTitle", () => {
  it("gives a PNG of the art's own size", async () => {
    const drawn = await drawCoverTitle({
      art: await sampleCover(),
      title: sampleBook.title,
      reference: REFERENCE,
      position: "top",
    });
    expect(drawn).toMatchObject({ mimeType: "image/png", width: 1024, height: 768 });
    expect(Buffer.from(drawn.bytes.subarray(1, 4)).toString()).toBe("PNG");
    expect(await pixelsOf(drawn.bytes)).toMatchObject({ width: 1024, height: 768 });
  });

  it.each([sampleBook.title, WORDS, WIDEST])("leaves the other half of the art as it was: %s", async (title) => {
    const bytes = await sampleCover();
    const art = await pixelsOf(bytes);
    const top = changedRows(art, await draw(bytes, title, REFERENCE, "top"));
    const bottom = changedRows(art, await draw(bytes, title, REFERENCE, "bottom"));
    expect(top.length).toBeGreaterThan(50);
    expect(top.at(-1)).toBeLessThan(384);
    expect(bottom.length).toBeGreaterThan(50);
    expect(bottom[0]).toBeGreaterThanOrEqual(384);
  });

  describe.each(SIZES)("on art of %i by %i", (width, height) => {
    it.each([
      ["a short title", "Noah"],
      ["the sample's title", sampleBook.title],
      ["120 characters of words", WORDS],
      ["120 times W", WIDEST],
    ])("keeps %s inside the safe edge", async (_name, title) => {
      if (title.length > 100) expect(title.length).toBe(120);
      const art = await plain("black", width, height);
      for (const position of POSITIONS) {
        for (const reference of [REFERENCE, null]) {
          const ink = inkOf(await draw(art, title, reference, position));
          expect(ink.left).toBeGreaterThanOrEqual(Math.floor(width * 0.05));
          expect(ink.right).toBeLessThan(Math.ceil(width * 0.95));
          if (position === "top") expect(ink.top).toBeGreaterThanOrEqual(Math.floor(height * 0.05));
          else expect(ink.bottom).toBeLessThan(Math.ceil(height * 0.95));
          expect(ink.bottom - ink.top + 1).toBeLessThanOrEqual(Math.ceil(height * 0.38));
        }
      }
    });
  });

  it("keeps the longest reference inside the safe edge", async () => {
    const ink = inkOf(await draw(await plain("black"), "Noah", "The Song of Solomon 119:105-119:112 ".repeat(4)));
    expect(ink.left).toBeGreaterThanOrEqual(51);
    expect(ink.right).toBeLessThan(973);
  });

  it.each([
    [1, "Noah"],
    [2, sampleBook.title],
    [3, WORDS],
  ])("writes an ordinary title on at most three lines: %i for %s", async (lines, title) => {
    expect(inkOf(await draw(await plain("black"), title, null)).bands).toHaveLength(lines);
  });

  it("puts large white letters on a shade dark enough to read, on white art", async () => {
    const white = await plain("white");
    for (const title of ["Noah", WORDS]) {
      const ink = inkOf(await draw(await plain("black"), title, REFERENCE));
      const { data, width } = await draw(white, title, REFERENCE);
      // The first column has the shade alone, without the shadow, which only makes it darker.
      for (let row = ink.top; row <= ink.bottom; row += 1) {
        const value = data[row * width * 4]! / 255;
        const light = value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        expect(1.05 / (light + 0.05)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it.each(["Noah", WORDS, WIDEST])("fades the shade softly into the picture: %s", async (title) => {
    const white = await plain("white");
    for (const position of POSITIONS) {
      const { data, width, height } = await draw(white, title, REFERENCE, position);
      const column = Array.from({ length: height }, (_, row) => data[row * width * 4]!);
      const steps = column.slice(1).map((value, row) => Math.abs(value - column[row]!));
      expect(Math.max(...steps)).toBeLessThanOrEqual(12);
      expect(Math.max(...column)).toBe(255);
    }
  });

  it("adds the reference under the title, in smaller letters", async () => {
    const art = await plain("black");
    const [title, ...none] = inkOf(await draw(art, "Noah", null)).bands;
    expect(none).toEqual([]);
    const [above, under, ...more] = inkOf(await draw(art, "Noah", "Genesis 6")).bands;
    expect(more).toEqual([]);
    expect(above).toEqual(title);
    expect(under!.bottom - under!.top).toBeLessThan((above!.bottom - above!.top) * 0.6);
  });

  it("leaves out what the fonts do not have", async () => {
    const art = await sampleCover();
    const drawn = async (title: string, reference: string | null = null) =>
      Buffer.from((await drawCoverTitle({ art, title, reference, position: "top" })).bytes);
    expect((await drawn("Noah 🐑")).equals(await drawn("Noah"))).toBe(true);
    expect((await drawn("失われた羊")).equals(Buffer.from(art))).toBe(true);
    expect((await drawn("失われた羊", REFERENCE)).equals(Buffer.from(art))).toBe(false);
  });

  it("draws the title it is given, also an empty one or one that is too long", async () => {
    const art = await plain("black");
    const empty = await drawCoverTitle({ art, title: "", reference: null, position: "top" });
    expect(Buffer.from(empty.bytes).equals(Buffer.from(art))).toBe(true);
    expect(inkOf(await draw(art, `${WORDS} ${WORDS} ${WORDS}`, null)).bottom).toBeLessThan(384);
  });

  it("draws on the smallest and the most stretched art", async () => {
    for (const [width, height] of [[1, 1], [2000, 10], [10, 2000]] as const) {
      const drawn = await drawCoverTitle({
        art: await plain("white", width, height),
        title: WORDS,
        reference: REFERENCE,
        position: "bottom",
      });
      expect(drawn).toMatchObject({ width, height });
    }
  });

  it("refuses bytes that are no picture", async () => {
    const drawing = drawCoverTitle({ art: Buffer.from("hello"), title: "Noah", reference: null, position: "top" });
    await expect(drawing).rejects.toMatchObject({ code: "unreadable_file", part: "the cover" });
  });
});
