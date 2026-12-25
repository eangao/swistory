import "server-only";
import type { FileStore } from "@swistory/shared/storage";
import { errorCodes } from "./gate";

const TRIES = 3;
const PAUSE_MS = 200;

/** A file still in the store. `reason` is an error's code or name, never its message. */
export type LeftFile = { key: string; reason: string };

const reasonOf = (error: unknown) => errorCodes(error)[0] ?? (error instanceof Error ? error.name : "unknown");

/**
 * The same file store, but it tries a removal three times, and `left` names each file it still
 * could not remove. Once a book's rows are gone, nothing else knows its files.
 */
export function patientFiles(store: FileStore): { files: FileStore; left: readonly LeftFile[] } {
  const left: LeftFile[] = [];

  async function remove(key: string) {
    for (let tried = 1; ; tried++) {
      try {
        return await store.remove(key);
      } catch (error) {
        if (tried === TRIES) {
          left.push({ key, reason: reasonOf(error) });
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      }
    }
  }

  return { files: { ...store, remove }, left };
}
