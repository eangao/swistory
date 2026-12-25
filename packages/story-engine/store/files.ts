import { randomUUID } from "node:crypto";
import type { FileRef } from "../contract";

type FileColumns<P extends string> = Record<`${P}Key` | `${P}MimeType`, string | null> &
  Record<`${P}Width` | `${P}Height`, number | null>;

/** A row's four file columns as a FileRef, or null when there is no file. */
export function readFile<P extends string>(row: FileColumns<P>, prefix: P): FileRef | null {
  // TypeScript cannot follow a name it builds, so the two kinds of column are named here.
  const texts: Record<string, string | null> = row;
  const sizes: Record<string, number | null> = row;
  const key = texts[`${prefix}Key`];
  const mimeType = texts[`${prefix}MimeType`];
  if (!key || !mimeType) return null;
  return { key, mimeType, width: sizes[`${prefix}Width`] ?? null, height: sizes[`${prefix}Height`] ?? null };
}

/** A FileRef as a row's four file columns, all null for no file. */
export const fileColumns = <P extends string>(prefix: P, file: FileRef | null) =>
  ({
    [`${prefix}Key`]: file?.key ?? null,
    [`${prefix}MimeType`]: file?.mimeType ?? null,
    [`${prefix}Width`]: file?.width ?? null,
    [`${prefix}Height`]: file?.height ?? null,
  }) as FileColumns<P>;

/** The old file, unless it is the one still in use. */
export const leftOver = (old: FileRef | null, now: FileRef | null): FileRef[] =>
  old && old.key !== now?.key ? [old] : [];

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
};

/** A new key for a book's file. The random part makes every new picture a new key, so no cache shows the old one. */
export function bookFileKey(bookId: string, name: string, mimeType: string): string {
  const extension = EXTENSIONS[mimeType];
  if (!extension) throw new Error(`A book has no files of type ${mimeType}`);
  return `books/${bookId}/${name}-${randomUUID()}.${extension}`;
}
