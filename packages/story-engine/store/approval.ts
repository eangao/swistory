import type { Db } from "@swistory/shared/db";
import { books, pages } from "@swistory/shared/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { bookState as bookStateSchema, type BookState, type PictureState } from "../contract";
import { changeBook, changePage } from "./change";
import { BookStoreError } from "./errors";
import type { BookRow } from "./rows";

// Approval, and how a book moves between its states (the design, section 9).

const isReady = (state: PictureState, what: string) => {
  if (state !== "ready") throw new BookStoreError("not_ready", `${what} has no ready picture to approve`);
};

/** Whether every page is there and approved, and the cover too. */
async function everyPartApproved(tx: Db, book: Pick<BookRow, "id" | "pageCount">): Promise<boolean> {
  const [now] = await tx.select({ cover: books.coverApprovedAt }).from(books).where(eq(books.id, book.id));
  const rows = await tx.select({ approvedAt: pages.approvedAt }).from(pages).where(eq(pages.bookId, book.id));
  return Boolean(now?.cover) && rows.length === book.pageCount && rows.every((page) => page.approvedAt);
}

/** The last approval of a book in review makes the whole book approved. */
async function approveWhenComplete(tx: Db, book: BookRow) {
  if (book.state === "in_review" && (await everyPartApproved(tx, book))) {
    await tx.update(books).set({ state: "approved", approvedAt: new Date() }).where(eq(books.id, book.id));
  }
}

export async function approvePage(db: Db, pageId: string): Promise<void> {
  await changePage(db, pageId, { reopens: false }, async (tx, page, book) => {
    isReady(page.pictureState, "This page");
    await tx
      .update(pages)
      .set({ approvedAt: page.approvedAt ?? new Date() })
      .where(eq(pages.id, pageId));
    await approveWhenComplete(tx, book);
  });
}

export async function approveCover(db: Db, bookId: string): Promise<void> {
  await changeBook(db, bookId, { reopens: false }, async (tx, book) => {
    isReady(book.coverArtState, "This cover");
    await tx
      .update(books)
      .set({ coverApprovedAt: book.coverApprovedAt ?? new Date() })
      .where(eq(books.id, bookId));
    await approveWhenComplete(tx, book);
  });
}

/** Approves every page and the cover, and so the book. All of it or none of it. */
export async function approveAll(db: Db, bookId: string): Promise<void> {
  await changeBook(db, bookId, { reopens: false }, async (tx, book) => {
    if (book.state !== "in_review" && book.state !== "approved") {
      throw new BookStoreError("not_allowed", "A book is approved once it is ready to check");
    }
    const rows = await tx.select().from(pages).where(eq(pages.bookId, bookId));
    for (const page of rows) isReady(page.pictureState, `Page ${page.pageNumber}`);
    isReady(book.coverArtState, "The cover");

    const now = new Date();
    await tx
      .update(pages)
      .set({ approvedAt: now })
      .where(and(eq(pages.bookId, bookId), isNull(pages.approvedAt)));
    await tx
      .update(books)
      .set({ coverApprovedAt: book.coverApprovedAt ?? now })
      .where(eq(books.id, bookId));
    await approveWhenComplete(tx, book);
  });
}

// `approved` to `in_review` also happens by itself, on any change to an approved part.
const MOVES: Record<BookState, readonly BookState[]> = {
  draft: ["making"],
  making: ["in_review", "failed"],
  failed: ["making"],
  in_review: ["approved"],
  approved: ["in_review"],
};

/** Moves a book to another state. Saying the state it is already in is fine. */
export async function setBookState(db: Db, bookId: string, state: BookState): Promise<void> {
  bookStateSchema.parse(state);
  await changeBook(db, bookId, { reopens: false }, async (tx, book) => {
    if (book.state === state) return;
    if (!MOVES[book.state].includes(state)) {
      throw new BookStoreError("not_allowed", `A book does not go from ${book.state} to ${state}`);
    }
    if (state === "in_review" && (await tx.$count(pages, eq(pages.bookId, bookId))) !== book.pageCount) {
      throw new BookStoreError("not_ready", "The story is not written yet");
    }
    if (state === "approved" && !(await everyPartApproved(tx, book))) {
      throw new BookStoreError("not_ready", "Every page and the cover must be approved first");
    }
    await tx
      .update(books)
      .set({ state, approvedAt: state === "approved" ? new Date() : null })
      .where(eq(books.id, bookId));
  });
}
