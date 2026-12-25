import type { FileStore, StoredFile } from "./file-store";

/** Files in a map, for tests. It lives in one process, so an app cannot see what a worker put. */
export function createMemoryStore(): FileStore {
  const files = new Map<string, StoredFile>();
  const copy = ({ bytes, mimeType }: StoredFile): StoredFile => ({ bytes: Uint8Array.from(bytes), mimeType });

  return {
    async put(key, bytes, mimeType) {
      files.set(key, copy({ bytes, mimeType }));
    },
    async get(key) {
      const file = files.get(key);
      return file ? copy(file) : null;
    },
    async remove(key) {
      files.delete(key);
    },
    // Not an address a browser can open; it lets a test see which key was asked for.
    async urlFor(key) {
      return `memory:${key}`;
    },
  };
}
