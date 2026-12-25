import { storageEnv } from "../env";
import type { FileStore } from "./file-store";
import { createMemoryStore } from "./memory";
import { createR2Store } from "./r2";

export type { FileStore, StoredFile } from "./file-store";
export { createMemoryStore } from "./memory";

let store: FileStore | undefined;

/**
 * R2 when its values are set, the memory store when none is. Apps and stages use `getBookFiles`
 * (@swistory/story-engine/sample), which adds the sample book's own files.
 */
export function getFileStore(): FileStore {
  if (!store) {
    const env = storageEnv();
    store = env ? createR2Store(env) : createMemoryStore();
  }
  return store;
}
