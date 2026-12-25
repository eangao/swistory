// Server only: it reads files. A screen imports the data from @swistory/story-engine/sample/book.
export * from "./book";
export { makeSampleBook } from "./make-sample-book";
export { readSampleFile } from "./sample-files";
export { getBookFiles, withSampleFiles, type SampleUrls } from "./with-sample-files";
