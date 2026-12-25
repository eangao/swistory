import { getFileStore, type FileStore } from "@swistory/shared/storage";
import { isSampleFile, readSampleFile, SAMPLE_PREFIX } from "./sample-files";

/** Where the app serves a sample file, given its `sample/` key. */
export type SampleUrls = { urlForSample: (key: string) => string };

/** A file store that also has the sample book's files. They can be read, never written or removed. */
export function withSampleFiles(store: FileStore, { urlForSample }: SampleUrls): FileStore {
  const isSample = (key: string) => key.startsWith(SAMPLE_PREFIX);
  const refuseSample = (key: string) => {
    if (isSample(key)) throw new Error(`${key} is the sample book's and cannot be changed`);
  };

  return {
    async put(key, bytes, mimeType) {
      refuseSample(key);
      await store.put(key, bytes, mimeType);
    },
    async get(key) {
      if (!isSample(key)) return store.get(key);
      return isSampleFile(key) ? readSampleFile(key) : null;
    },
    async remove(key) {
      refuseSample(key);
      await store.remove(key);
    },
    async urlFor(key, options) {
      return isSample(key) ? urlForSample(key) : store.urlFor(key, options);
    },
  };
}

/** The file store the apps and the stages use. */
export const getBookFiles = (urls: SampleUrls): FileStore => withSampleFiles(getFileStore(), urls);
