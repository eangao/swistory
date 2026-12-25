"use server";

import { and, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { getAuthAdmin } from "@swistory/shared/auth/admin";
import { getClaims } from "@swistory/shared/auth/claims";
import { endSession } from "@swistory/shared/auth/end-session";
import { logAuthFailure } from "@swistory/shared/auth/log-failure";
import { signedInRecently } from "@swistory/shared/auth/recent";
import { getDb } from "@swistory/shared/db";
import { books as booksTable, jobs, providerCalls } from "@swistory/shared/db/schema";
import { BookStoreError, deleteBook, listBooks, type BookSummary } from "@swistory/story-engine/store";
import { bookFiles } from "./book-files";
import { errorCodes, getAccount, requestPath } from "./gate";
import { goTo } from "./go-to";
import { patientFiles } from "./patient-files";
import { withNext } from "./safe-next";

export type DeleteResult = {
  status: "error";
  code: "email_mismatch" | "sign_in_again" | "not_switched_on" | "still_making" | "failed";
};

const inputSchema = z.object({ email: z.string() });
const plain = (email: string) => email.trim().toLowerCase();

const refuse = (code: DeleteResult["code"]): DeleteResult => ({ status: "error", code });

/** Whether the account has a job that has not ended. One page's new picture runs while its book is in review. */
async function hasOpenJob(accountId: string): Promise<boolean> {
  const open = await getDb()
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.accountId, accountId), inArray(jobs.state, ["queued", "running"])))
    .limit(1);
  return open.length > 0;
}

/** The account's books, or why none may be deleted now. */
async function findBooks(accountId: string): Promise<BookSummary[] | "still_making" | "failed"> {
  try {
    const books = await listBooks(getDb(), accountId);
    const making = books.some(({ state }) => state === "making") || (await hasOpenJob(accountId));
    return making ? "still_making" : books;
  } catch (error) {
    // Only the code: Drizzle's message quotes the values of the query.
    console.error("Deleting an account failed:", errorCodes(error)[0] ?? "unknown");
    return "failed";
  }
}

/** Removes the books one by one and stops at the first that fails. False when one did. */
async function deleteBooks(books: BookSummary[]): Promise<boolean> {
  for (const { id } of books) {
    const { files, left } = patientFiles(bookFiles());
    try {
      await deleteBook(getDb(), files, id);
    } catch (error) {
      // Already deleted, in another tab.
      if (error instanceof BookStoreError && error.code === "not_found") continue;
      // Files are removed after the rows, so with one left the book is gone, and this line is all
      // that says where the file is. The error's class cannot tell: a refused connection has the same.
      if (left.length > 0) {
        const keys = left.map(({ key }) => key);
        console.error("Files of a deleted book could not be removed:", keys, left[0]!.reason);
      } else {
        console.error("Deleting a book failed:", id, errorCodes(error)[0] ?? "unknown");
      }
      return false;
    }
  }
  return true;
}

/**
 * Empties what was typed and what came back from the account's provider calls. The rows stay, with
 * their cost, so this comes before the books go: a call may name only its book or its job. False
 * when it failed.
 */
async function emptyProviderCalls(accountId: string): Promise<boolean> {
  const db = getDb();
  const itsBooks = db.select({ id: booksTable.id }).from(booksTable).where(eq(booksTable.ownerId, accountId));
  const itsJobs = db.select({ id: jobs.id }).from(jobs).where(eq(jobs.accountId, accountId));
  try {
    await db
      .update(providerCalls)
      .set({ request: null, response: null, errorMessage: null })
      .where(
        or(
          eq(providerCalls.accountId, accountId),
          inArray(providerCalls.bookId, itsBooks),
          inArray(providerCalls.jobId, itsJobs),
        ),
      );
    return true;
  } catch (error) {
    console.error("Emptying an account's provider calls failed:", errorCodes(error)[0] ?? "unknown");
    return false;
  }
}

/** Why the account's books are not all gone, or null when they are. */
async function clearBooks(accountId: string): Promise<DeleteResult["code"] | null> {
  // Twice, for a book or a job started in another tab while the first ones were being deleted.
  for (let pass = 1; pass <= 2; pass++) {
    const books = await findBooks(accountId);
    if (typeof books === "string") return books;
    if (!(await emptyProviderCalls(accountId))) return "failed";
    if (books.length === 0) return null;
    if (!(await deleteBooks(books))) return "failed";
  }

  const books = await findBooks(accountId);
  if (typeof books === "string") return books;
  if (books.length === 0) return null;
  console.error("Deleting an account stopped: new books keep appearing");
  return "failed";
}

/**
 * Deletes the account, its books, and their files. Every check comes before the first thing is
 * removed, and the sign in record goes last: while it stands, pressing again finishes the
 * rest, except files the log already names as left behind. Open to somebody who has not accepted
 * the current terms: refusing them must not keep their account.
 */
export async function deleteAccount(input: { email: string }): Promise<DeleteResult> {
  const account = await getAccount();

  const typed = inputSchema.safeParse(input);
  if (!typed.success || plain(typed.data.email) !== plain(account.email)) return refuse("email_mismatch");

  const claims = await getClaims();
  if (!claims || !signedInRecently(claims, Date.now() / 1000)) return refuse("sign_in_again");

  const admin = getAuthAdmin();
  if (!admin) return refuse("not_switched_on");

  const stopped = await clearBooks(account.id);
  if (stopped) return refuse(stopped);

  try {
    // The database then removes the account's row and all that is the person's, and keeps the
    // money history with no name on it.
    await admin.deleteAccount(account.id);
  } catch (error) {
    logAuthFailure("Deleting an account", error);
    return refuse("failed");
  }

  await endSession();
  goTo("/sign-in?notice=account_deleted");
}

/** For a sign in too old to delete with: signs out, and comes back to the same page after a new one. */
export async function signInAgain(): Promise<never> {
  await getAccount();
  const from = await requestPath();
  await endSession();
  goTo(withNext("/sign-in", from));
}
