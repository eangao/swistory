import { createMemoryStore, type FileStore } from "@swistory/shared/storage";
import type { ApprovedBook } from "../../contract";
import { withSampleFiles } from "../../sample";
import { honestyDraft, sampleBook } from "../../sample/book";
import { checkApproved } from "../approved";

// For tests: approved books made from the sample, and a store with its files.

const pageId = (n: number) => `5a3b1e00-0000-4000-8000-${String(9000 + n).padStart(12, "0")}`;

/** The sample book with some parts changed. */
export const bookWith = (changes: Partial<ApprovedBook>): ApprovedBook => checkApproved({ ...sampleBook, ...changes });

/** The sample's pages over and over. They are short enough for the youngest band, so the band stays. */
export function bookOfPages(count: 6 | 10 | 14): ApprovedBook {
  const pages = Array.from({ length: count }, (_, index) => ({
    ...sampleBook.pages[index % sampleBook.pages.length]!,
    id: pageId(index + 1),
    pageNumber: index + 1,
  }));
  return bookWith({ pageCount: count, pages });
}

/** The character-building story, with the sample's pictures. */
export function characterBook(changes: Partial<ApprovedBook> = {}): ApprovedBook {
  const { title, kind, scriptureRef, value, closingVerseRef, questions } = honestyDraft;
  const pages = honestyDraft.pages.map(({ text, illustrationPrompt }, index) => ({
    ...sampleBook.pages[index]!,
    id: pageId(100 + index),
    text,
    illustrationPrompt,
    narrations: [],
  }));
  return bookWith({ title, kind, scriptureRef, value, closingVerseRef, questions, faithfulness: null, pages, ...changes });
}

/** The sample's files, and room for more. */
export const sampleFiles = (): FileStore => withSampleFiles(createMemoryStore(), { urlForSample: (key) => key });
