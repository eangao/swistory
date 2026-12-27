"use server";

import { z } from "zod";
import type { BookShown } from "@/lib/book-shown";
import { readShown } from "./book-shown";
import { errorCodes, requireAccount } from "./gate";
import { goTo } from "./go-to";

// What the screens of a book call to read it, start work, and remove it: the gate, the input
// check, and the work in plain functions beside this file.

const readSchema = z.object({ bookId: z.uuid() });

export type ReadAnswer = { status: "shown"; shown: BookShown } | { status: "error" };

/** The book as it is now. A screen asks again while a job is open. */
export async function readBook(input: { bookId: string }): Promise<ReadAnswer> {
  const account = await requireAccount();
  const asked = readSchema.safeParse(input);
  if (!asked.success) return { status: "error" };

  let shown: BookShown | null;
  try {
    shown = await readShown(account.id, asked.data.bookId);
  } catch (error) {
    console.error("Reading a book failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
  if (!shown) goTo("/books");
  return { status: "shown", shown };
}
