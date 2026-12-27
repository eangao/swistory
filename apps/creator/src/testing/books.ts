import { eq } from "drizzle-orm";
import type { AccountSettings } from "@swistory/shared/db/account-settings";
import { accounts, books, jobs } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import type { JobKind, JobState } from "@swistory/shared/db/values";
import type { Book, BookState } from "@swistory/story-engine/contract";
import { makeSampleBook } from "@swistory/story-engine/sample";
import type { FailureCode, Making } from "@swistory/story-engine/stages";
import { approveAll, ensureAccount, getBook } from "@swistory/story-engine/store";
import { bookFiles } from "@/server/book-files";
import { testDb } from "./db";

// Accounts, whole books, and jobs for tests. A test file that uses them calls openTestDb() and
// mocks @swistory/shared/db with @/testing/db.

export async function newAccount(settings: Partial<AccountSettings> = {}): Promise<string> {
  const id = await addAuthUser(testDb().client);
  await ensureAccount(testDb().db, { id, email: "parent@example.com" });
  await testDb().db.update(accounts).set({ settings }).where(eq(accounts.id, id));
  return id;
}

/** The sample book as the account's own, with every picture and voice. */
export async function wholeBook(accountId: string, state: "in_review" | "approved" = "in_review"): Promise<Book> {
  const { db } = testDb();
  const book = await makeSampleBook(db, bookFiles(), accountId);
  if (state === "in_review") return book;
  await approveAll(db, book.id, book);
  return (await getBook(db, book.id))!;
}

/** Writes the state and nothing else, past the rules of how a book moves. */
export async function setState(bookId: string, state: BookState): Promise<void> {
  await testDb().db.update(books).set({ state }).where(eq(books.id, bookId));
}

/** The shape of jobs.progress, which story-engine does not export. */
export type Progress = {
  mode: Making["mode"];
  parts: {
    kind: "story" | "check" | "words" | "character" | "cover" | "page" | "voice";
    number: number | null;
    state: "waiting" | "making" | "done" | "failed" | "blocked";
    code: FailureCode | null;
  }[];
  voiceId: string;
  picturesStarted: boolean;
  chargedJobId: string | null;
  resumes: number;
  changes: { position: number; name: string; description: string }[];
};

type NewJob = {
  kind: JobKind;
  state: JobState;
  progress?: Partial<Progress>;
  failureCode?: FailureCode;
  pageId?: string;
};

/** Writes a job's row and nothing else: the book stays as it is. */
export async function addJob(book: Book, { progress: given, ...job }: NewJob): Promise<string> {
  const progress: Progress = {
    mode: "whole",
    parts: [],
    voiceId: "sample",
    picturesStarted: false,
    chargedJobId: null,
    resumes: 0,
    changes: [],
    ...given,
  };
  const [row] = await testDb()
    .db.insert(jobs)
    .values({ ...job, progress, bookId: book.id, accountId: book.ownerId })
    .returning({ id: jobs.id });
  return row!.id;
}
