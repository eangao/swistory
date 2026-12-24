export type StoredFile = { bytes: Uint8Array; mimeType: string };

/**
 * Where pictures and sound are kept. A key is the file's place, such as `books/<id>/page-1-x.png`.
 * The store is private: a file reaches a browser only through a short-lived address from `urlFor`.
 */
export interface FileStore {
  put(key: string, bytes: Uint8Array, mimeType: string): Promise<void>;
  /** Null when there is no such file. An outage throws. */
  get(key: string): Promise<StoredFile | null>;
  /** Removing a file that is not there is fine. */
  remove(key: string): Promise<void>;
  urlFor(key: string, options: { expiresInSeconds: number }): Promise<string>;
}
