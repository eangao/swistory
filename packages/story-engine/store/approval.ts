import type { Db } from "@swistory/shared/db";
import { books, pages } from "@swistory/shared/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { bookState as bookStateSchema, type BookState, type Cover, type Page, type PictureState } from "../contract";
import { changeBook, changePage } from "./change";
import { BookStoreError } from "./errors";
import { readFile } from "./files";
import { toCover, toTapTarget, type BookRow, type PageRow } from "./rows";

// Approval, and how a book moves between its states (the design, section 9).

// An adult approves what they saw. A job may save another picture between the look and the press,
// so every approval is given what was on the screen and is refused when that has changed. A Page or
// a Book fits, and so does a BookView, as long as it is the one that was shown.
type SeenFile = { key: string } | null;
export type SeenPage = Pick<Page, "text" | "tapTarget"> & { picture: SeenFile };
export type SeenCover = {
  title: string;
  cover: Pick<Cover, "titlePosition" | "showReference"> & { art: SeenFile; titled: SeenFile };
};
export type SeenBook = SeenCover & { pages: readonly SeenPage[] };

const wasSeen = (same: boolean, what: string) => {
  if (!same) throw new BookStoreError("changed", `${what} has changed since it was looked at`);
};

const pageFace = ({ text, tapTarget: { label, object, spot }, picture }: SeenPage) =>
  JSON.stringify([text, label, object, spot && [spot.x, spot.y, spot.radius], picture?.key]);

const coverFace = ({ title, cover }: SeenCover) =>
  JSON.stringify([title, cover.art?.key, cover.titled?.key, cover.titlePosition, cover.showReference]);

function checkPage(page: PageRow, seen: SeenPage | undefined, what: string) {
  isReady(page.pictureState, what);
  const now = { text: page.text, tapTarget: toTapTarget(page), picture: readFile(page, "picture") };
  wasSeen(seen !== undefined && pageFace(now) === pageFace(seen), what);
}

function checkCover(book: BookRow, seen: SeenCover, what: string) {
  isReady(book.coverArtState, what);
  wasSeen(coverFace({ title: book.title, cover: toCover(book) }) === coverFace(seen), what);
}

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

export async function approvePage(db: Db, pageId: string, seen: SeenPage): Promise<void> {
  await changePage(db, pageId, { reopens: false }, async (tx, page, book) => {
    checkPage(page, seen, "This page");
    await tx
      .update(pages)
      .set({ approvedAt: page.approvedAt ?? new Date() })
      .where(eq(pages.id, pageId));
    await approveWhenComplete(tx, book);
  });
}

export async function approveCover(db: Db, bookId: string, seen: SeenCover): Promise<void> {
  await changeBook(db, bookId, { reopens: false }, async (tx, book) => {
    checkCover(book, seen, "This cover");
    await tx
      .update(books)
      .set({ coverApprovedAt: book.coverApprovedAt ?? new Date() })
      .where(eq(books.id, bookId));
    await approveWhenComplete(tx, book);
  });
}

/** Approves every page and the cover, and so the book. All of it or none of it. */
export async function approveAll(db: Db, bookId: string, seen: SeenBook): Promise<void> {
  await changeBook(db, bookId, { reopens: false }, async (tx, book) => {
    if (book.state !== "in_review" && book.state !== "approved") {
      throw new BookStoreError("not_allowed", "A book is approved once it is ready to check");
    }
    const rows = await tx.select().from(pages).where(eq(pages.bookId, bookId));
    for (const page of rows) checkPage(page, seen.pages[page.pageNumber - 1], `Page ${page.pageNumber}`);
    checkCover(book, seen, "The cover");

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
