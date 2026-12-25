import type { Db } from "@swistory/shared/db";
import { books, characters, pages } from "@swistory/shared/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Book, Character, FaithfulnessNote, FileRef } from "../contract";
import { changeBook, changePage } from "./change";
import { BookStoreError } from "./errors";
import { getBook } from "./read";
import { setFaithfulness } from "./write-book";
import { setCharacter, setCharacterReference, setPageWords } from "./write-parts";

// What a job writes that no screen does (the making job design, section 5).

/** The book, held until the transaction ends. Null when it is gone or not this owner's. */
export async function lockBook(tx: Db, bookId: string, owner?: { ownerId: string }): Promise<Book | null> {
  // Postgres throws on an id that is not one; it names no book.
  if (!z.uuid().safeParse(bookId).success) return null;
  const [found] = await tx
    .select({ id: books.id })
    .from(books)
    .where(and(eq(books.id, bookId), owner ? eq(books.ownerId, owner.ownerId) : undefined))
    .for("update");
  return found ? getBook(tx, bookId, owner) : null;
}

/** A character's new look with the picture drawn from it, so the two never disagree. */
export async function saveCharacterLook(
  db: Db,
  characterId: string,
  { reference, ...look }: Pick<Character, "name" | "description"> & { reference: FileRef },
): Promise<FileRef[]> {
  return db.transaction(async (tx) => {
    await setCharacter(tx, characterId, look);
    return setCharacterReference(tx, characterId, reference);
  });
}

/**
 * A page's new words with what their check found, both or neither. `notes` are for the whole book;
 * only this page's are taken, so two rewrites side by side cannot undo each other. A book that was
 * never checked takes them all. Null: not a Bible story.
 */
export async function saveRewrite(
  db: Db,
  pageId: string,
  { text, notes }: { text: string; notes: FaithfulnessNote[] | null },
): Promise<void> {
  // setPageWords is what reopens an approved book.
  await changePage(db, pageId, { reopens: false }, async (tx, page, book) => {
    if (book.kind === "bible" && !notes) {
      throw new BookStoreError("not_allowed", "New words for a Bible story are checked first");
    }
    await setPageWords(tx, pageId, text);
    if (!notes) return;
    const isThisPage = (note: FaithfulnessNote) => note.pageNumber === page.pageNumber;
    const kept = book.faithfulness
      ? [...book.faithfulness.filter((note) => !isThisPage(note)), ...notes.filter(isThisPage)]
      : [...notes];
    await setFaithfulness(tx, book.id, kept.sort((a, b) => a.pageNumber - b.pageNumber));
  });
}

/** Of the named parts, by position and page number, those still `making` go back to `waiting`. */
export async function restPictures(
  db: Db,
  bookId: string,
  parts: { characters: number[]; cover: boolean; pages: number[] },
): Promise<void> {
  if (parts.characters.length === 0 && !parts.cover && parts.pages.length === 0) return;
  // Nothing in `making` is approved, so nothing is reopened.
  await changeBook(db, bookId, { reopens: false }, async (tx) => {
    await tx
      .update(characters)
      .set({ referenceState: "waiting" })
      .where(
        and(
          eq(characters.bookId, bookId),
          inArray(characters.position, parts.characters),
          eq(characters.referenceState, "making"),
        ),
      );
    await tx
      .update(pages)
      .set({ pictureState: "waiting" })
      .where(
        and(eq(pages.bookId, bookId), inArray(pages.pageNumber, parts.pages), eq(pages.pictureState, "making")),
      );
    if (parts.cover) {
      await tx
        .update(books)
        .set({ coverArtState: "waiting" })
        .where(and(eq(books.id, bookId), eq(books.coverArtState, "making")));
    }
  });
}
