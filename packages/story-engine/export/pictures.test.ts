import { createCanvas, loadImage, type Canvas } from "@napi-rs/canvas";
import { createMemoryStore, type FileStore } from "@swistory/shared/storage";
import type { FileRef } from "../contract";
import { readSampleFile } from "../sample";
import { sampleBook } from "../sample/book";
import { DownloadError } from "./errors";
import { openPicture, readPicture, toPng, toPrintJpeg } from "./pictures";

const file: FileRef = { key: "books/secret-key.png", mimeType: "image/png", width: 80, height: 60 };

/** A small picture with enough going on that cutting it in half loses something. */
function drawing(width = 80, height = 60): Canvas {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  for (let x = 0; x < width; x += 4) {
    for (let y = 0; y < height; y += 4) {
      context.fillStyle = (x + y) % 8 ? "black" : "white";
      context.fillRect(x, y, 3, 3);
    }
  }
  return canvas;
}

/** White, with a solid black block in the middle. */
function block(): Canvas {
  const canvas = createCanvas(80, 60);
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, 80, 60);
  context.fillStyle = "black";
  context.fillRect(20, 15, 40, 30);
  return canvas;
}

/** The red of the pixel in the middle of a picture file: near 0 in the black block. */
async function middleOf(bytes: Uint8Array): Promise<number> {
  const image = await loadImage(Buffer.from(bytes));
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  // On white, so that a picture with nothing in it does not read as black.
  context.fillStyle = "white";
  context.fillRect(0, 0, image.width, image.height);
  context.drawImage(image, 0, 0);
  return context.getImageData(image.width >> 1, image.height >> 1, 1, 1).data[0]!;
}

const half = (bytes: Uint8Array) => bytes.subarray(0, bytes.length >> 1);

/** The PNG with one byte changed in the middle of its picture data. */
function spoiled(png: Uint8Array): Uint8Array {
  const bytes = Buffer.from(png);
  const type = bytes.indexOf("IDAT");
  const at = type + 4 + (bytes.readUInt32BE(type - 4) >> 1);
  bytes[at] = bytes[at]! ^ 0xff;
  return bytes;
}

const storeWith = async (bytes: Uint8Array): Promise<FileStore> => {
  const files = createMemoryStore();
  await files.put(file.key, bytes, file.mimeType);
  return files;
};

const caught = async (promise: Promise<unknown>): Promise<DownloadError> => {
  const error = await promise.then(
    () => new Error("Nothing was thrown"),
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(DownloadError);
  return error as DownloadError;
};

describe("readPicture", () => {
  it("names the part of a missing file", async () => {
    const error = await caught(readPicture(createMemoryStore(), file, "page 3"));
    expect(error).toMatchObject({ code: "missing_file", part: "page 3", message: "The picture for page 3 is missing" });
  });

  it("passes on nothing of what the store said when it fails", async () => {
    const files: FileStore = {
      ...createMemoryStore(),
      get: async () => {
        throw new Error("no books/secret-key.png");
      },
    };
    const error = await caught(readPicture(files, file, "the cover"));
    expect(error).toMatchObject({
      code: "store_unavailable",
      part: "the cover",
      message: "The picture for the cover could not be fetched",
    });
    expect(error.cause).toBeUndefined();
    expect(`${error.message}\n${error.stack}`).not.toContain("secret-key");
  });

  it("opens a stored picture", async () => {
    const stored = await readSampleFile(sampleBook.cover.art!.key);
    const picture = await readPicture(await storeWith(stored!.bytes), file, "the cover");
    expect(picture).toMatchObject({ isPng: true, width: 1024, height: 768 });
  });

  it.each<[string, () => Promise<Uint8Array>]>([
    ["an empty file", async () => new Uint8Array()],
    ["a text", async () => Buffer.from("hello")],
    ["an SVG", async () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>')],
    ["a PNG cut at half", async () => half(await drawing().encode("png"))],
    ["a PNG with one byte changed", async () => spoiled(await drawing().encode("png"))],
    ["a JPEG cut at half", async () => half(await drawing().encode("jpeg", 90))],
    ["a WebP cut at half", async () => half(await drawing().encode("webp", 90))],
  ])("refuses %s", async (_name, bytes) => {
    const error = await caught(readPicture(await storeWith(await bytes()), file, "page 3"));
    expect(error).toMatchObject({ code: "unreadable_file", part: "page 3" });
    expect(error.message).toBe("The picture for page 3 cannot be read");
    expect(error.cause).toBeUndefined();
  });

  it.each(["jpeg", "webp"] as const)("opens a %s marked as a PNG, and makes a PNG of it", async (format) => {
    const picture = await readPicture(await storeWith(await drawing().encode(format, 90)), file, "page 3");
    expect(picture.isPng).toBe(false);
    const png = await toPng(picture);
    expect(Buffer.from(png.subarray(1, 4)).toString()).toBe("PNG");
    expect(await openPicture(png, "page 3")).toMatchObject({ isPng: true, width: 80, height: 60 });
  });

  it.each(["png", "jpeg", "webp"] as const)("opens a whole %s with more bytes after its end", async (format) => {
    const encoded = format === "png" ? await drawing().encode("png") : await drawing().encode(format, 90);
    const longer = Buffer.concat([encoded, Buffer.alloc(100, 7)]);
    expect(await openPicture(longer, "page 3")).toMatchObject({ width: 80, height: 60 });
  });

  it("is not fooled by an end marker in a JPEG's header, such as a thumbnail's", async () => {
    const jpeg = await drawing().encode("jpeg", 90);
    // An APP1 segment of eight bytes, its length included, right after the start marker.
    const app1 = Buffer.from([0xff, 0xe1, 0x00, 0x06, 0xff, 0xd8, 0xff, 0xd9]);
    const whole = Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]);
    expect(await openPicture(whole, "page 3")).toMatchObject({ width: 80, height: 60 });
    const error = await caught(openPicture(half(whole), "page 3"));
    expect(error).toMatchObject({ code: "unreadable_file" });
  });
});

describe("toPng", () => {
  it.each(["jpeg", "webp"] as const)("keeps what is in a %s", async (format) => {
    const picture = await openPicture(await block().encode(format, 90), "page 3");
    expect(await middleOf(await toPng(picture))).toBeLessThan(10);
  });

  it("gives a PNG back byte for byte", async () => {
    const stored = await drawing().encode("png");
    const png = await toPng(await readPicture(await storeWith(stored), file, "page 3"));
    expect(Buffer.from(png).equals(stored)).toBe(true);
  });
});

describe("toPrintJpeg", () => {
  const printed = async (canvas: Canvas) => toPrintJpeg(await openPicture(await canvas.encode("png"), "page 3"));

  it("makes a wide picture 2048 across and leaves a small one its size", async () => {
    const big = await printed(drawing(3000, 1500));
    expect(big).toMatchObject({ width: 2048, height: 1024 });
    expect(await openPicture(big.bytes, "page 3")).toMatchObject({ isPng: false, width: 2048, height: 1024 });
    expect(await printed(drawing(100, 50))).toMatchObject({ width: 100, height: 50 });
  });

  it("keeps what is in the picture", async () => {
    expect(await middleOf((await printed(block())).bytes)).toBeLessThan(10);
  });

  it("puts a see-through picture on white", async () => {
    const jpeg = await printed(createCanvas(40, 40));
    const canvas = createCanvas(40, 40);
    const context = canvas.getContext("2d");
    context.drawImage(await loadImage(Buffer.from(jpeg.bytes)), 0, 0);
    const [red, green, blue] = context.getImageData(20, 20, 1, 1).data;
    expect(Math.min(red!, green!, blue!)).toBeGreaterThan(250);
  });

  it("keeps the busiest picture under 1.5 MB", async () => {
    const canvas = createCanvas(2048, 1536);
    const context = canvas.getContext("2d");
    const noise = context.createImageData(2048, 1536);
    // Made-up noise that is the same every run.
    let seed = 1;
    for (let at = 0; at < noise.data.length; at += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      noise.data[at] = at % 4 === 3 ? 255 : seed >>> 24;
    }
    context.putImageData(noise, 0, 0);
    const jpeg = await printed(canvas);
    expect(jpeg.bytes.length).toBeLessThanOrEqual(1_500_000);
    expect(jpeg).toMatchObject({ width: 2048, height: 1536 });
  });
});
