import "server-only";
import { getDb } from "@swistory/shared/db";
import {
  approveAll,
  approveCover,
  approvePage,
  BookStoreError,
  getBook,
  type BookStoreErrorCode,
  type SeenBook,
  type SeenCover,
  type SeenPage,
} from "@swistory/story-engine/store";
import { errorCodes } from "./gate";

// A grown-up's approvals. Each passes on what the browser sent as seen, never a fresh read, so
// the store refuses whatever has changed since. A cover is never approved without the picture with
// its title on it: the store compares that picture's key, so one that was seen is one it has.

export type ApproveAnswer = { status: "approved" | "changed" | "not_ready" | "gone" | "error" };

const REFUSALS: Record<BookStoreErrorCode, ApproveAnswer["status"]> = {
  changed: "changed",
  not_ready: "not_ready",
  not_allowed: "not_ready",
  not_found: "gone",
};

async function answer(work: () => Promise<ApproveAnswer["status"]>): Promise<ApproveAnswer> {
  try {
    return { status: await work() };
  } catch (error) {
    if (error instanceof BookStoreError) return { status: REFUSALS[error.code] };
    console.error("Approving failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}

const ownBook = (accountId: string, bookId: string) => getBook(getDb(), bookId, { ownerId: accountId });

export const approvePageOf = (accountId: string, bookId: string, pageId: string, seen: SeenPage) =>
  answer(async () => {
    const book = await ownBook(accountId, bookId);
    if (!book?.pages.some((page) => page.id === pageId)) return "gone";
    await approvePage(getDb(), pageId, seen);
    return "approved";
  });

export const approveCoverOf = (accountId: string, bookId: string, seen: SeenCover) =>
  answer(async () => {
    if (!(await ownBook(accountId, bookId))) return "gone";
    if (!seen.cover.titled) return "not_ready";
    await approveCover(getDb(), bookId, seen);
    return "approved";
  });

export const approveAllOf = (accountId: string, bookId: string, seen: SeenBook) =>
  answer(async () => {
    if (!(await ownBook(accountId, bookId))) return "gone";
    if (!seen.cover.titled) return "not_ready";
    await approveAll(getDb(), bookId, seen);
    return "approved";
  });
