import { crc32 } from "node:zlib";
import { createCanvas, loadImage, type Image } from "@napi-rs/canvas";
import type { FileStore, StoredFile } from "@swistory/shared/storage";
import type { FileRef } from "../contract";
import { DownloadError } from "./errors";

export const PNG = "image/png";

/** A picture for print is no wider or taller than this, and aims to be no bigger in bytes, so a book is easy to send. */
const MOST_PIXELS = 2048;
const MOST_BYTES = 1_500_000;
const QUALITIES = [90, 85, 80, 70, 60];

export type Picture = { bytes: Uint8Array; isPng: boolean; image: Image; width: number; height: number };

const startsWith = (bytes: Buffer, start: string, at = 0) =>
  bytes.subarray(at, at + start.length).toString("latin1") === start;

/** Every chunk up to the end chunk is there and matches its own checksum. */
function wholePng(bytes: Buffer): boolean {
  // After the eight bytes of the signature, a chunk is: length, type, data, checksum.
  let at = 8;
  while (at + 12 <= bytes.length) {
    const end = at + 8 + bytes.readUInt32BE(at);
    if (end + 4 > bytes.length || crc32(bytes.subarray(at + 4, end)) !== bytes.readUInt32BE(end)) return false;
    if (startsWith(bytes, "IEND", at + 4)) return true;
    at = end + 4;
  }
  return false;
}

/**
 * An end marker follows the picture data. The header's segments are stepped over by their lengths, so the
 * end of a thumbnail inside one does not count. Bytes after the end are harmless.
 */
function wholeJpeg(bytes: Buffer): boolean {
  // After the start marker, a segment is: FF, its kind, its length (the two length bytes included), data.
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const kind = bytes[at + 1]!;
    // More FF before a marker is padding, and a few markers stand alone, with no length.
    if (kind === 0xff) at += 1;
    else if (kind === 0x01 || (kind >= 0xd0 && kind <= 0xd7)) at += 2;
    else {
      const next = at + 2 + bytes.readUInt16BE(at + 2);
      // FF DA starts the picture data.
      if (kind === 0xda) return bytes.indexOf(Buffer.from([0xff, 0xd9]), next) !== -1;
      at = next;
    }
  }
  return false;
}

/** At least as long as its header says: the length counts everything after its own eight bytes. */
const wholeWebp = (bytes: Buffer) => bytes.length >= 12 && bytes.readUInt32LE(4) + 8 <= bytes.length;

/**
 * The kind is told by the first bytes, not by the type written beside the file.
 * The decoder takes many cut or damaged files without a word and leaves part of the picture empty,
 * so each file is first checked to be whole.
 */
function kindOfWholeFile(bytes: Buffer): "png" | "jpeg" | "webp" | null {
  if (startsWith(bytes, "\x89PNG\r\n\x1a\n")) return wholePng(bytes) ? "png" : null;
  if (startsWith(bytes, "\xff\xd8\xff")) return wholeJpeg(bytes) ? "jpeg" : null;
  if (startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8)) return wholeWebp(bytes) ? "webp" : null;
  return null;
}

export async function openPicture(bytes: Uint8Array, part: string): Promise<Picture> {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kind = kindOfWholeFile(buffer);
  const image = kind ? await loadImage(buffer).catch(() => null) : null;
  if (!image?.width || !image.height) throw new DownloadError("unreadable_file", part);
  return { bytes, isPng: kind === "png", image, width: image.width, height: image.height };
}

export async function readPicture(files: FileStore, file: FileRef, part: string): Promise<Picture> {
  let stored: StoredFile | null;
  try {
    stored = await files.get(file.key);
  } catch {
    throw new DownloadError("store_unavailable", part);
  }
  if (!stored) throw new DownloadError("missing_file", part);
  return openPicture(stored.bytes, part);
}

/** A PNG goes out as it was stored; anything else is turned into one. */
export async function toPng(picture: Picture): Promise<Uint8Array> {
  if (picture.isPng) return picture.bytes;
  const canvas = createCanvas(picture.width, picture.height);
  canvas.getContext("2d").drawImage(picture.image, 0, 0);
  return canvas.encode("png");
}

/** The picture as it goes into the PDF: a JPEG, on white where it was see-through. */
export async function toPrintJpeg(picture: Picture): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const scale = Math.min(1, MOST_PIXELS / Math.max(picture.width, picture.height));
  const width = Math.max(1, Math.round(picture.width * scale));
  const height = Math.max(1, Math.round(picture.height * scale));

  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(picture.image, 0, 0, width, height);

  // The lowest quality is taken as it is.
  let bytes: Uint8Array = new Uint8Array();
  for (const quality of QUALITIES) {
    bytes = await canvas.encode("jpeg", quality);
    if (bytes.length <= MOST_BYTES) break;
  }
  return { bytes, width, height };
}
