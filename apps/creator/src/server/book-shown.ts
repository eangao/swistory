import "server-only";
import { getDb } from "@swistory/shared/db";
import { lookUpClosingVerse } from "@swistory/story-engine/bible";
import { toBookView, type Book } from "@swistory/story-engine/contract";
import { getBook } from "@swistory/story-engine/store";
import type { BookShown, ClosingVerse } from "@/lib/book-shown";
import { TRANSLATION_LABELS } from "@/lib/labels";
import { readCosts } from "./book-costs";
import { ADDRESS_SECONDS, bookFiles } from "./book-files";
import { getMaking, getOpenParts } from "./making";

// The one read behind every screen of a book. Who is asking is the page's or the action's to check.

/** The verse on a book's end page, with its words from the lookup. Null when the book has none. */
export async function closingVerseOf({
  closingVerseRef,
  translation,
}: Pick<Book, "closingVerseRef" | "translation">): Promise<ClosingVerse | null> {
  if (!closingVerseRef) return null;
  const answer = await lookUpClosingVerse(closingVerseRef, translation);
  const bible = TRANSLATION_LABELS[translation];
  return answer.found
    ? { reference: answer.reference, words: answer.text, bible }
    : { reference: closingVerseRef, words: null, bible };
}

/** Null when the book is not this account's, or is gone. */
export async function readShown(accountId: string, bookId: string): Promise<BookShown | null> {
  const asked = { accountId, bookId };
  // The jobs before the book, so what a job saves in between is never missed.
  const [making, parts] = await Promise.all([getMaking(asked), getOpenParts(asked)]);
  if (!parts) return null;
  const book = await getBook(getDb(), bookId, { ownerId: accountId });
  if (!book) return null;

  const files = bookFiles();
  const [view, costs, closingVerse] = await Promise.all([
    toBookView(book, (key) => files.urlFor(key, { expiresInSeconds: ADDRESS_SECONDS })),
    readCosts(),
    closingVerseOf(book),
  ]);
  return { book: view, making, parts, costs, closingVerse };
}

type Opened = { shown: BookShown } | { goTo: string };

/** For `/books/<id>`: a draft is finished on Create, and a book that is not there is in My books. */
export async function openBook(accountId: string, bookId: string): Promise<Opened> {
  const shown = await readShown(accountId, bookId);
  if (!shown) return { goTo: "/books" };
  return shown.book.state === "draft" ? { goTo: `/create?book=${shown.book.id}` } : { shown };
}

/** For the screens of a book that is made: ready to check, or approved. */
export async function openMadeBook(accountId: string, bookId: string): Promise<Opened> {
  const opened = await openBook(accountId, bookId);
  if ("goTo" in opened) return opened;
  const { id, state } = opened.shown.book;
  return state === "in_review" || state === "approved" ? opened : { goTo: `/books/${id}` };
}
