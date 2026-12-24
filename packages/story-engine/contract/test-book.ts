import type { Book, Page } from "./book";

// For tests: a whole approved Bible story, small enough to read, with one field changed at a time.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const picture = (key: string) => ({ key, mimeType: "image/png", width: 1024, height: 768 });

export const testPage = (pageNumber: number, over: Partial<Page> = {}): Page => ({
  id: id(100 + pageNumber),
  pageNumber,
  text: `Words of page ${pageNumber}.`,
  illustrationPrompt: "A hill.",
  picture: picture(`books/1/page-${pageNumber}.png`),
  pictureState: "ready",
  tapTarget: { label: "the hill", object: "a green hill", spot: null },
  approved: true,
  narrations: [
    {
      voiceId: "sample",
      audio: { key: `books/1/page-${pageNumber}.mp3`, mimeType: "audio/mpeg", width: null, height: null },
      durationMs: 1000,
      words: [{ text: "Words", startMs: 0, endMs: 500 }],
      stale: false,
    },
  ],
  ...over,
});

export const testBook = (over: Partial<Book> = {}): Book => ({
  id: id(1),
  ownerId: id(2),
  kind: "bible",
  title: "The Lost Sheep",
  scriptureRef: "Luke 15:3-7",
  value: null,
  closingVerseRef: null,
  translation: "web",
  questions: ["Who looks after you?"],
  ageBand: "3-5",
  pageCount: 6,
  styleId: "soft-watercolor",
  idea: "the lost sheep",
  storyPlan: "A plan.",
  language: "en",
  visibility: "only_me",
  state: "approved",
  faithfulness: [],
  cover: {
    illustrationPrompt: "A shepherd.",
    art: picture("books/1/cover.png"),
    artState: "ready",
    titled: null,
    titlePosition: "top",
    showReference: true,
    approved: true,
  },
  characters: [
    {
      id: id(50),
      position: 1,
      name: "The shepherd",
      description: "A kind man.",
      reference: picture("books/1/shepherd.png"),
      referenceState: "ready",
    },
  ],
  pages: [1, 2, 3, 4, 5, 6].map((n) => testPage(n)),
  createdAt: new Date("2026-12-24T00:00:00Z"),
  updatedAt: new Date("2026-12-24T00:00:00Z"),
  ...over,
});

/** The same book before its story is written. */
export const testDraftBook = (over: Partial<Book> = {}): Book =>
  testBook({
    title: "",
    questions: [],
    state: "draft",
    faithfulness: null,
    cover: {
      illustrationPrompt: "",
      art: null,
      artState: "waiting",
      titled: null,
      titlePosition: "top",
      showReference: true,
      approved: false,
    },
    characters: [],
    pages: [],
    ...over,
  });
