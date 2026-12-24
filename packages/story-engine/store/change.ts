import type { Db } from "@swistory/shared/db";
import { books, characters, pages } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import { notFound } from "./errors";
import type { BookRow, PageRow } from "./rows";

// Every write to a book goes through `changeBook`. It locks the book's row first, so an approval
// and a change to the same book never cross, and it keeps the rule that a change to what was
// approved takes the book off every shelf.

type Effect = {
  /** Whether the change touches something an adult approves. An approved book then goes back to review. */
  reopens: boolean;
};

export async function changeBook<T>(
  db: Db,
  bookId: string,
  { reopens }: Effect,
  change: (tx: Db, book: BookRow) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const [book] = await tx.select().from(books).where(eq(books.id, bookId)).for("update");
    if (!book) throw notFound("book");
    const result = await change(tx, book);
    await tx
      .update(books)
      .set({
        updatedAt: new Date(),
        ...(reopens && book.state === "approved" ? { state: "in_review" as const, approvedAt: null } : {}),
      })
      .where(eq(books.id, bookId));
    return result;
  });
}

/** The same for one page. The page is read after the book is locked. */
export async function changePage<T>(
  db: Db,
  pageId: string,
  effect: Effect,
  change: (tx: Db, page: PageRow, book: BookRow) => Promise<T>,
): Promise<T> {
  const [found] = await db.select({ bookId: pages.bookId }).from(pages).where(eq(pages.id, pageId));
  if (!found) throw notFound("page");
  return changeBook(db, found.bookId, effect, async (tx, book) => {
    const [page] = await tx.select().from(pages).where(eq(pages.id, pageId));
    if (!page) throw notFound("page");
    return change(tx, page, book);
  });
}

/** The same for one character, which nobody approves by itself. */
export async function changeCharacter<T>(
  db: Db,
  characterId: string,
  change: (tx: Db, character: typeof characters.$inferSelect) => Promise<T>,
): Promise<T> {
  const [found] = await db
    .select({ bookId: characters.bookId })
    .from(characters)
    .where(eq(characters.id, characterId));
  if (!found) throw notFound("character");
  return changeBook(db, found.bookId, { reopens: false }, async (tx) => {
    const [character] = await tx.select().from(characters).where(eq(characters.id, characterId));
    if (!character) throw notFound("character");
    return change(tx, character);
  });
}
