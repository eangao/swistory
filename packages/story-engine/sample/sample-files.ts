import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { StoredFile } from "@swistory/shared/storage";
import type { FileRef } from "../contract";
import { sampleBook } from "./book";

/** Every key that starts with this is one of the sample book's files in the repo. */
export const SAMPLE_PREFIX = "sample/";

const FOLDER = join("packages", "story-engine", "sample", "files");

// The files the sample book names, and no others, so a key can never reach outside the folder.
const NAMED = new Map<string, FileRef>(
  [
    sampleBook.cover.art,
    ...sampleBook.characters.map((character) => character.reference!),
    ...sampleBook.pages.flatMap((page) => [page.picture, ...page.narrations.map((each) => each.audio)]),
  ].map((file) => [file.key, file]),
);

let folder: string | undefined;

/**
 * Looks up from the working folder, because a bundled app or worker has no source folder beside
 * it: the repo root under test, `apps/creator` for the app and the worker. A deployment has to
 * carry the folder along (see this package's AGENTS.md).
 */
function sampleFolder(): string {
  if (folder) return folder;
  let from = /* turbopackIgnore: true */ process.cwd();
  for (;;) {
    const candidate = join(/* turbopackIgnore: true */ from, FOLDER);
    if (existsSync(/* turbopackIgnore: true */ candidate)) return (folder = candidate);
    const up = dirname(from);
    if (up === from) throw new Error(`The sample book's files are not here: no ${FOLDER} above the working folder`);
    from = up;
  }
}

export const isSampleFile = (key: string) => NAMED.has(key);

/** The bytes and the type of one of the sample book's files, by its `sample/` key. */
export async function readSampleFile(key: string): Promise<StoredFile> {
  const file = NAMED.get(key);
  if (!file) throw new Error(`${key} is not one of the sample book's files`);
  const path = join(/* turbopackIgnore: true */ sampleFolder(), key.slice(SAMPLE_PREFIX.length));
  return { bytes: new Uint8Array(await readFile(/* turbopackIgnore: true */ path)), mimeType: file.mimeType };
}
