"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getAuthAdmin } from "@swistory/shared/auth/admin";
import { getClaims } from "@swistory/shared/auth/claims";
import { endSession } from "@swistory/shared/auth/end-session";
import { logAuthFailure } from "@swistory/shared/auth/log-failure";
import { signedInRecently } from "@swistory/shared/auth/recent";
import { getDb } from "@swistory/shared/db";
import { jobs } from "@swistory/shared/db/schema";
import { BookStoreError, deleteBook, listBooks, type BookSummary } from "@swistory/story-engine/store";
import { bookFiles } from "./book-files";
import { errorCodes, getAccount, requireAccount } from "./gate";
import { goTo } from "./go-to";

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

/** Removes the books one by one and stops at the first that fails. False when one did. */
async function deleteBooks(books: BookSummary[]): Promise<boolean> {
  const files = bookFiles();
  for (const { id } of books) {
    try {
      await deleteBook(getDb(), files, id);
    } catch (error) {
      // Already deleted, in another tab.
      if (error instanceof BookStoreError && error.code === "not_found") continue;
      if (error instanceof AggregateError) {
        // Its rows are gone, so this line is all that says where the files left behind are: books/<id>/.
        console.error("A deleted book's files could not all be removed:", id);
      } else {
        // Only the code: Drizzle's message quotes the values of the query.
        console.error("Deleting a book failed:", id, errorCodes(error)[0] ?? "unknown");
      }
      return false;
    }
  }
  return true;
}

/**
 * Deletes the account, its books, and their files. Every check comes before the first thing is
 * removed, and the sign in record goes last: while it stands, pressing again finishes the rest.
 */
export async function deleteAccount(input: { email: string }): Promise<DeleteResult> {
  const account = await requireAccount();

  const typed = inputSchema.safeParse(input);
  if (!typed.success || plain(typed.data.email) !== plain(account.email)) return refuse("email_mismatch");

  const claims = await getClaims();
  if (!claims || !signedInRecently(claims, Date.now() / 1000)) return refuse("sign_in_again");

  const admin = getAuthAdmin();
  if (!admin) return refuse("not_switched_on");

  let books: BookSummary[];
  try {
    books = await listBooks(getDb(), account.id);
    if (books.some(({ state }) => state === "making") || (await hasOpenJob(account.id))) return refuse("still_making");
  } catch (error) {
    console.error("Deleting an account failed:", errorCodes(error)[0] ?? "unknown");
    return refuse("failed");
  }

  if (!(await deleteBooks(books))) return refuse("failed");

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

/** For a sign in too old to delete with: signs out, and comes back to Settings after a new one. */
export async function signInAgain(): Promise<never> {
  await getAccount();
  await endSession();
  goTo("/sign-in?next=/settings");
}
