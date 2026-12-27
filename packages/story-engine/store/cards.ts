import type { Db } from "@swistory/shared/db";
import { books } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { AgeBand } from "../contract";
import { listBooks, type BookSummary } from "./read";

/** What a card on My books shows: the summary, who the book is for, and the idea it came from. */
export type BookCard = BookSummary & { ageBand: AgeBand; idea: string };

/** For My books: listBooks, in its order, with each book's age band and idea. */
export async function listBookCards(db: Db, ownerId: string): Promise<BookCard[]> {
  const summaries = await listBooks(db, ownerId);
  const rows = await db
    .select({ id: books.id, ageBand: books.ageBand, idea: books.idea })
    .from(books)
    .where(eq(books.ownerId, ownerId));
  const extras = new Map(rows.map(({ id, ...extra }) => [id, extra]));
  // A book deleted between the two reads has no row here, and no card.
  return summaries.flatMap((summary) => {
    const extra = extras.get(summary.id);
    return extra ? [{ ...summary, ...extra }] : [];
  });
}
