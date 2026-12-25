import "server-only";
import type { FileStore } from "@swistory/shared/storage";
import { getBookFiles } from "@swistory/story-engine/sample";

/** How long a file's address works on a creator page. Each visit makes new ones. */
export const ADDRESS_SECONDS = 60 * 60;

/** The same for Read mode, which cannot ask for new ones: a tablet left open over a nap still reads. */
export const READING_SECONDS = 12 * 60 * 60;

/** Where this app serves one of the sample book's files: app/sample-files/[...key]/route.ts. */
export const sampleFileUrl = (key: string) => `/sample-files/${key.slice("sample/".length)}`;

/** The file store the app uses: the only source of a file's address. */
export const bookFiles = (): FileStore => getBookFiles({ urlForSample: sampleFileUrl });
