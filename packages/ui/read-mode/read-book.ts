import type { BookView } from "@swistory/story-engine";

// What Read mode is given. It crosses to the browser, where anyone with a book's link can read it,
// so every field is copied by name: a field added to the book never comes along by itself.

export type ReadPicture = { url: string; width: number | null; height: number | null };
export type ReadNarration = { url: string; words: { text: string; startMs: number }[] };
export type ReadPage = {
  pageNumber: number;
  text: string;
  picture: ReadPicture;
  /** The scene in words: the picture's alternative text. */
  description: string;
  tap: { label: string; spot: { x: number; y: number; radius: number } | null };
  narration: ReadNarration | null;
};
export type ReadBook = {
  title: string;
  kind: BookView["kind"];
  scriptureRef: string | null;
  value: string | null;
  closingVerseRef: string | null;
  translation: BookView["translation"];
  questions: string[];
  ageBand: BookView["ageBand"];
  cover: ReadPicture;
  pages: ReadPage[];
};

type PageView = BookView["pages"][number];
type FileView = NonNullable<PageView["picture"]>;

const toPicture = ({ url, width, height }: FileView): ReadPicture => ({ url, width, height });

/** The asked voice, else the page's first. A stale narration is never played. */
function toNarration(narrations: PageView["narrations"], voiceId: string): ReadNarration | null {
  const fresh = narrations.filter((narration) => !narration.stale);
  const chosen = fresh.find((narration) => narration.voiceId === voiceId) ?? fresh[0];
  if (!chosen) return null;
  return { url: chosen.audio.url, words: chosen.words.map(({ text, startMs }) => ({ text, startMs })) };
}

function toPage(page: PageView, voiceId: string): ReadPage {
  if (!page.picture) throw new Error(`This book has no picture for page ${page.pageNumber}`);
  const { label, spot } = page.tapTarget;
  return {
    pageNumber: page.pageNumber,
    text: page.text,
    picture: toPicture(page.picture),
    description: page.illustrationPrompt,
    tap: { label, spot: spot ? { x: spot.x, y: spot.y, radius: spot.radius } : null },
    narration: toNarration(page.narrations, voiceId),
  };
}

/** Trims a book for reading. Call it on the server: the whole `BookView` never goes to a browser. */
export function toReadBook(book: BookView, { voiceId }: { voiceId: string }): ReadBook {
  if (book.state !== "approved") throw new Error("This book is not approved");
  if (!book.cover.art) throw new Error("This book has no cover picture");
  return {
    title: book.title,
    kind: book.kind,
    scriptureRef: book.scriptureRef,
    value: book.value,
    closingVerseRef: book.closingVerseRef,
    translation: book.translation,
    questions: [...book.questions],
    ageBand: book.ageBand,
    cover: toPicture(book.cover.art),
    pages: book.pages.map((page) => toPage(page, voiceId)),
  };
}
