"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { creditKind, PAGE_COUNTS } from "@swistory/shared/db/values";
import { characterSchema } from "@swistory/story-engine/contract";
import { MOST_CHARACTERS } from "@/lib/book-limits";
import type { BookShown } from "@/lib/book-shown";
import { readShown } from "./book-shown";
import {
  carryOn,
  drawPictures,
  newCover,
  newPicture,
  newWords,
  readAloud,
  redrawCharacters,
  removeBook,
  stopBook,
  type ChangeAnswer,
  type CharacterChange,
  type RemoveAnswer,
  type ShownCost,
  type StopAnswer,
  type WorkAnswer,
} from "./book-work";
import { errorCodes, requireAccount } from "./gate";
import { goTo } from "./go-to";

// What the screens of a book call to read it, start work, and remove it: the gate, the input
// check, and the work in plain functions beside this file.

const bookSchema = z.object({ bookId: z.uuid() });
const shownCost = z.object({ credits: z.number().int().min(0), kind: creditKind }).nullable();
const costedSchema = z.object({ bookId: z.uuid(), shownCost });
const stopSchema = z.object({ bookId: z.uuid(), creditsBack: z.boolean() });
const pageNumber = z.number().int().min(1).max(Math.max(...PAGE_COUNTS));
const pageSchema = z.object({ bookId: z.uuid(), pageNumber, shownCost });
const charactersSchema = z.object({
  bookId: z.uuid(),
  changes: z
    .array(
      z
        .object({
          characterId: z.uuid(),
          // A space at an end is not a new look, and must not draw a book again.
          name: z.string().trim().pipe(characterSchema.shape.name).optional(),
          description: z.string().trim().pipe(characterSchema.shape.description).optional(),
        })
        .refine(({ name, description }) => name !== undefined || description !== undefined),
    )
    .max(MOST_CHARACTERS),
  shownCost,
});

export type ReadAnswer = { status: "shown"; shown: BookShown } | { status: "error" };

/** The book as it is now. A screen asks again while a job is open. */
export async function readBook(input: { bookId: string }): Promise<ReadAnswer> {
  const account = await requireAccount();
  const asked = bookSchema.safeParse(input);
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

/** My books shows whether a book is being made. */
function refreshAfter<T extends ChangeAnswer | StopAnswer>(answer: T): T {
  if (answer.status === "started" || answer.status === "stopped") revalidatePath("/books");
  return answer;
}

export async function makeNewPicture(input: {
  bookId: string;
  pageNumber: number;
  shownCost: ShownCost;
}): Promise<WorkAnswer> {
  const account = await requireAccount();
  const asked = pageSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const { bookId, pageNumber, shownCost } = asked.data;
  return refreshAfter(await newPicture(account.id, bookId, pageNumber, shownCost));
}

export async function makeNewCover(input: { bookId: string; shownCost: ShownCost }): Promise<WorkAnswer> {
  const account = await requireAccount();
  const asked = costedSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return refreshAfter(await newCover(account.id, asked.data.bookId, asked.data.shownCost));
}

export async function rewriteWords(input: {
  bookId: string;
  pageNumber: number;
  shownCost: ShownCost;
}): Promise<WorkAnswer> {
  const account = await requireAccount();
  const asked = pageSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const { bookId, pageNumber, shownCost } = asked.data;
  return refreshAfter(await newWords(account.id, bookId, pageNumber, shownCost));
}

export async function drawMissingPictures(input: { bookId: string }): Promise<WorkAnswer> {
  const account = await requireAccount();
  const asked = bookSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return refreshAfter(await drawPictures(account.id, asked.data.bookId));
}

export async function makeVoices(input: { bookId: string }): Promise<WorkAnswer> {
  const account = await requireAccount();
  const asked = bookSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return refreshAfter(await readAloud(account.id, asked.data.bookId));
}

/** Carry on or Try again, for a book or for its characters. */
export async function continueBook(input: { bookId: string; shownCost: ShownCost }): Promise<WorkAnswer> {
  const account = await requireAccount();
  const asked = costedSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return refreshAfter(await carryOn(account.id, asked.data.bookId, asked.data.shownCost));
}

/** Save and redraw pictures: a started one goes to the book, which shows the making screen. */
export async function changeCharacters(input: {
  bookId: string;
  changes: CharacterChange[];
  shownCost: ShownCost;
}): Promise<ChangeAnswer> {
  const account = await requireAccount();
  const asked = charactersSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const { bookId, changes, shownCost } = asked.data;
  const answer = refreshAfter(await redrawCharacters(account.id, bookId, changes, shownCost));
  if (answer.status === "started") goTo(`/books/${bookId}`);
  return answer;
}

export async function stopMaking(input: { bookId: string; creditsBack: boolean }): Promise<StopAnswer> {
  const account = await requireAccount();
  const asked = stopSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return refreshAfter(await stopBook(account.id, asked.data.bookId, asked.data.creditsBack));
}

export async function deleteStoryBook(input: { bookId: string }): Promise<RemoveAnswer> {
  const account = await requireAccount();
  const asked = bookSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const answer = await removeBook(account.id, asked.data.bookId);
  if (answer.status === "deleted") {
    revalidatePath("/books");
    goTo("/books");
  }
  return answer;
}
