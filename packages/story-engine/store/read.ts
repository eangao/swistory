import type { Db } from "@swistory/shared/db";
import { books, pages } from "@swistory/shared/db/schema";
import { and, count, desc, eq, type SQL } from "drizzle-orm";
import { z } from "zod";
import {
  approvedBook,
  bookSchema,
  type ApprovedBook,
  type Book,
  type BookState,
  type Cover,
  type PageCount,
  type StoryKind,
} from "../contract";
import { findWholeBook, toBook, toCover } from "./rows";

// An id often comes from an address. One that is not an id names no book; Postgres would throw.
const isId = (id: string) => z.uuid().safeParse(id).success;

/** The whole book, or null. With an `ownerId`, only that owner's; one that is undefined owns nothing. */
export async function getBook(db: Db, bookId: string, owner?: { ownerId: string | undefined }): Promise<Book | null> {
  if (!isId(bookId) || (owner && !owner.ownerId)) return null;
  const row = await findWholeBook(
    db,
    and(eq(books.id, bookId), owner?.ownerId ? eq(books.ownerId, owner.ownerId) : undefined),
  );
  return row ? bookSchema.parse(toBook(row)) : null;
}

/**
 * The book as a child may see it, or null if any part is not approved. The only read of a whole
 * book the reader app uses. The characters come without their reference pictures: those are for
 * drawing, and no adult approves one. It says nothing about who may see it: the caller checks that.
 */
export async function getApprovedBook(db: Db, bookId: string): Promise<ApprovedBook | null> {
  if (!isId(bookId)) return null;
  const row = await findWholeBook(db, and(eq(books.id, bookId), eq(books.state, "approved")));
  if (!row) return null;
  const book = toBook(row);
  const characters = book.characters.map((each) => ({ ...each, reference: null, referenceState: "waiting" as const }));
  return approvedBook.safeParse({ ...book, characters }).data ?? null;
}

/** What a shelf shows of a book. */
export type BookSummary = {
  id: string;
  title: string;
  kind: StoryKind;
  state: BookState;
  cover: Cover;
  pageCount: PageCount;
  approvedPages: number;
  updatedAt: Date;
};

async function summaries(db: Db, where: SQL | undefined): Promise<BookSummary[]> {
  const rows = await db
    .select({ book: books, approvedPages: count(pages.approvedAt) })
    .from(books)
    .leftJoin(pages, eq(pages.bookId, books.id))
    .where(where)
    .groupBy(books.id)
    .orderBy(desc(books.updatedAt), books.id);
  return rows.map(({ book, approvedPages }) => ({
    id: book.id,
    title: book.title,
    kind: book.kind,
    state: book.state,
    cover: toCover(book),
    pageCount: book.pageCount,
    approvedPages,
    updatedAt: book.updatedAt,
  }));
}

/** For My books: every book of the owner, the last changed first. */
export const listBooks = (db: Db, ownerId: string) => summaries(db, eq(books.ownerId, ownerId));

/** For Our books: the approved ones only. */
export const listApprovedBooks = (db: Db, ownerId: string) =>
  summaries(db, and(eq(books.ownerId, ownerId), eq(books.state, "approved")));
