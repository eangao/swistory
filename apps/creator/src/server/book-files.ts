import "server-only";
import type { FileStore } from "@swistory/shared/storage";
import { getBookFiles } from "@swistory/story-engine/sample";

/** Where this app serves one of the sample book's files: app/sample-files/[...key]/route.ts. */
export const sampleFileUrl = (key: string) => `/sample-files/${key.slice("sample/".length)}`;

/** The file store the app uses: the only source of a file's address. */
export const bookFiles = (): FileStore => getBookFiles({ urlForSample: sampleFileUrl });
