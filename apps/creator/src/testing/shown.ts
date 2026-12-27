import type { Costs, BookShown } from "@/lib/book-shown";
import type { BookView } from "@swistory/story-engine/contract";
import type { Making, OpenPart, PictureView } from "@swistory/story-engine/stages";

// What a screen of a book is given, for tests that need no database.

export const BOOK_ID = "0b1f4a52-7b1e-4f0e-9a3d-2f7c1d9e5a10";

/** A picture in the file store. `time` tells one read's address from the next one's. */
export const fileAt = (key: string, time = 1) => ({
  key,
  url: `https://files.test/${key}?t=${time}`,
  mimeType: "image/webp",
  width: 1024,
  height: 768,
});

const freePart: OpenPart = { open: null, failure: null, lastTryFailed: null, newPictureFree: false };

const COSTS: Costs = {
  "cost:book:6": { credits: 2, kind: "picture" },
  "cost:book:10": { credits: 3, kind: "picture" },
  "cost:book:14": { credits: 4, kind: "picture" },
  "cost:characters": { credits: 3, kind: "picture" },
  "cost:new_cover": { credits: 1, kind: "picture" },
  "cost:new_picture": { credits: 1, kind: "picture" },
  "cost:rewrite": { credits: 1, kind: "picture" },
} as Costs;

const pageId = (pageNumber: number) => `00000000-0000-4000-8000-00000000000${pageNumber}`;

type Given = {
  book?: Partial<BookView>;
  cover?: Partial<BookView["cover"]>;
  /** Changes to the first page. */
  page?: Partial<BookView["pages"][number]>;
  /** Changes to what is open for the first page. */
  part?: Partial<BookShown["parts"]["pages"][number]>;
  making?: Partial<Making> | null;
  parts?: Partial<BookShown["parts"]>;
  costs?: Partial<Costs>;
  /** Goes into every address. */
  time?: number;
};

/** A Bible story of two pages, ready to check, with its titled cover. No job was ever kept. */
export function shownBook({ book, cover, page, part, making, parts, costs, time = 1 }: Given = {}): BookShown {
  const pages: BookView["pages"] = [1, 2].map((pageNumber) => ({
    id: pageId(pageNumber),
    pageNumber,
    text: `The words of page ${pageNumber}.`,
    illustrationPrompt: "A shepherd on a hill",
    picture: fileAt(`page-${pageNumber}`, time),
    pictureState: "ready",
    tapTarget: { label: "the sheep", object: "a sheep", spot: null },
    approved: false,
    narrations: [
      {
        voiceId: "sample",
        audio: { ...fileAt(`voice-${pageNumber}`, time), mimeType: "audio/mpeg", width: null, height: null },
        durationMs: 1000,
        words: [],
        stale: false,
      },
    ],
    ...(pageNumber === 1 && page),
  }));
  return {
    book: {
      id: BOOK_ID,
      kind: "bible",
      state: "in_review",
      title: "The Lost Sheep",
      scriptureRef: "Luke 15:3-7",
      closingVerseRef: null,
      translation: "web",
      questions: ["Why did the shepherd look for the sheep?"],
      faithfulness: null,
      value: null,
      ageBand: "3-5",
      pageCount: 6,
      styleId: "soft-watercolor",
      cover: {
        art: fileAt("cover-art", time),
        artState: "ready",
        titled: fileAt("cover-titled", time),
        titlePosition: "top",
        showReference: true,
        approved: false,
        ...cover,
      },
      characters: [],
      pages,
      ...book,
    } as unknown as BookView,
    making: making ? openMaking(making) : null,
    parts: {
      cover: freePart,
      pages: [1, 2].map((pageNumber) => ({
        ...freePart,
        pageNumber,
        wordsFailure: null,
        ...(pageNumber === 1 && part),
      })),
      ...parts,
    },
    costs: { ...COSTS, ...costs },
    closingVerse: null,
  };
}

const waiting: PictureView = { state: "waiting", picture: null };

/** The job of a book whose story is written, with the first page drawn and the second on its way. */
function openMaking(given: Partial<Making>): Making {
  return {
    jobId: "job-1",
    kind: "book",
    mode: "whole",
    status: "making",
    failureCode: null,
    steps: {
      story: { state: "done", done: 1, of: 1 },
      characters: { state: "done", done: 1, of: 1 },
      pictures: { state: "making", done: 1, of: 3 },
      voice: { state: "waiting", done: 0, of: 2 },
    },
    cover: waiting,
    pages: [
      { pageNumber: 1, state: "ready", picture: { key: "page-1", url: fileAt("page-1").url } },
      { pageNumber: 2, state: "drawing", picture: null },
    ],
    cancel: { allowed: true, creditsBack: true },
    next: null,
    ...given,
  };
}

/** The same book while it is being made. */
export const bookInMaking = ({ making, book, ...given }: Given = {}): BookShown =>
  shownBook({ ...given, book: { state: "making", ...book }, making: { ...making } });
