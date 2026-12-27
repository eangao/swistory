import "server-only";
import { lookUpClosingVerse } from "@swistory/story-engine/bible";
import type { Book } from "@swistory/story-engine/contract";
import type { ClosingVerse } from "@/lib/book-shown";
import { TRANSLATION_LABELS } from "@/lib/labels";

// By itself, so that the public sample page takes in nothing of the database or the making.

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
