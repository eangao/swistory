import type { Db } from "@swistory/shared/db";
import { books } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { AgeBand } from "../contract";
import { listBooks, type BookSummary } from "./read";

/** What a card on My books shows: the summary and who the book is for. */
export type BookCard = BookSummary & { ageBand: AgeBand };

/** For My books: listBooks, in its order, with each book's age band. */
export async function listBookCards(db: Db, ownerId: string): Promise<BookCard[]> {
  const summaries = await listBooks(db, ownerId);
  const rows = await db.select({ id: books.id, ageBand: books.ageBand }).from(books).where(eq(books.ownerId, ownerId));
  const ageBands = new Map(rows.map((row) => [row.id, row.ageBand]));
  // A book deleted between the two reads has no band, and no card.
  return summaries.flatMap((summary) => {
    const ageBand = ageBands.get(summary.id);
    return ageBand ? [{ ...summary, ageBand }] : [];
  });
}
