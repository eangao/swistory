"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PAGE_COUNTS } from "@swistory/shared/db/values";
import { coverSchema, MAX_CHARACTERS, tapTargetSchema } from "@swistory/story-engine/contract";
import type { SeenBook, SeenCover, SeenPage } from "@swistory/story-engine/store";
import { MOST_QUESTIONS, TAP_LABEL_LETTERS } from "@/lib/book-limits";
import { approveAllOf, approveCoverOf, approvePageOf, type ApproveAnswer } from "./approvals";
import {
  passageOf,
  saveQuestions,
  saveTapLabel,
  saveTitle,
  saveWords,
  type EditAnswer,
  type PassageAnswer,
} from "./book-edits";
import { drawTitle, type Place, type TitleAnswer } from "./cover-title";
import { requireAccount } from "./gate";
import { goTo } from "./go-to";

// What the screens of a book call to change it and approve it: the gate, the input check, and the
// work in plain functions beside this file.

/** Of a file that was shown, only which one it was. */
const seenFile = z.object({ key: z.string().max(1024) }).nullable();
const placeShape = {
  titlePosition: coverSchema.shape.titlePosition,
  showReference: coverSchema.shape.showReference,
};
const seenPage = z.object({
  text: z.string().max(MAX_CHARACTERS.pageText),
  tapTarget: tapTargetSchema,
  picture: seenFile,
});
const seenCoverShape = {
  title: z.string().max(MAX_CHARACTERS.title),
  cover: z.object({ ...placeShape, art: seenFile, titled: seenFile }),
};

const pageSchema = z.object({ bookId: z.uuid(), pageId: z.uuid(), seen: seenPage });
const oneCoverSchema = z.object({ bookId: z.uuid(), seen: z.object(seenCoverShape) });
const allSchema = z.object({
  bookId: z.uuid(),
  seen: z.object({ ...seenCoverShape, pages: z.array(seenPage).max(Math.max(...PAGE_COUNTS)) }),
});
const drawSchema = z.object({ bookId: z.uuid(), place: z.object(placeShape).optional() });

const bookSchema = z.object({ bookId: z.uuid() });
const onPageShape = { bookId: z.uuid(), pageId: z.uuid() };
const wordsSchema = z.object({ ...onPageShape, text: z.string().max(MAX_CHARACTERS.pageText) });
const labelSchema = z.object({ ...onPageShape, label: z.string().max(TAP_LABEL_LETTERS) });
const questionsSchema = z.object({
  bookId: z.uuid(),
  questions: z.array(z.string().max(MAX_CHARACTERS.question)).max(MOST_QUESTIONS),
});
const titleSchema = z.object({ bookId: z.uuid(), title: z.string().max(MAX_CHARACTERS.title) });

/** My books shows how many pages are approved, and whether the book is. */
function refreshAfter(answer: ApproveAnswer): ApproveAnswer {
  if (answer.status === "approved") revalidatePath("/books");
  return answer;
}

export async function approvePage(input: { bookId: string; pageId: string; seen: SeenPage }): Promise<ApproveAnswer> {
  const account = await requireAccount();
  const asked = pageSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const { bookId, pageId, seen } = asked.data;
  return refreshAfter(await approvePageOf(account.id, bookId, pageId, seen));
}

export async function approveCover(input: { bookId: string; seen: SeenCover }): Promise<ApproveAnswer> {
  const account = await requireAccount();
  const asked = oneCoverSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return refreshAfter(await approveCoverOf(account.id, asked.data.bookId, asked.data.seen));
}

/** Approve all and open book: an approved one opens in Read mode. */
export async function approveAll(input: { bookId: string; seen: SeenBook }): Promise<ApproveAnswer> {
  const account = await requireAccount();
  const asked = allSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const { bookId, seen } = asked.data;
  const answer = refreshAfter(await approveAllOf(account.id, bookId, seen));
  if (answer.status === "approved") goTo(`/books/${bookId}/read`);
  return answer;
}

export async function drawCover(input: { bookId: string; place?: Place }): Promise<TitleAnswer> {
  const account = await requireAccount();
  const asked = drawSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const answer = await drawTitle(account.id, asked.data.bookId, asked.data.place);
  // Without art a new place is still saved, and saving one unapproves the cover.
  if (answer.status === "drawn" || (answer.status === "no_art" && asked.data.place)) revalidatePath("/books");
  return answer;
}

/** A change by hand can take an approval away, and moves a book up My books. */
function refreshAfterEdit(answer: EditAnswer): EditAnswer {
  if (answer.status === "saved") revalidatePath("/books");
  return answer;
}

export async function savePageWords(input: { bookId: string; pageId: string; text: string }): Promise<EditAnswer> {
  const account = await requireAccount();
  const asked = wordsSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const { bookId, pageId, text } = asked.data;
  return refreshAfterEdit(await saveWords(account.id, bookId, pageId, text));
}

export async function savePageTapLabel(input: { bookId: string; pageId: string; label: string }): Promise<EditAnswer> {
  const account = await requireAccount();
  const asked = labelSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  const { bookId, pageId, label } = asked.data;
  return refreshAfterEdit(await saveTapLabel(account.id, bookId, pageId, label));
}

export async function saveBookQuestions(input: { bookId: string; questions: string[] }): Promise<EditAnswer> {
  const account = await requireAccount();
  const asked = questionsSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return refreshAfterEdit(await saveQuestions(account.id, asked.data.bookId, asked.data.questions));
}

export async function saveBookTitle(input: { bookId: string; title: string }): Promise<EditAnswer> {
  const account = await requireAccount();
  const asked = titleSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return refreshAfterEdit(await saveTitle(account.id, asked.data.bookId, asked.data.title));
}

export async function readPassage(input: { bookId: string }): Promise<PassageAnswer> {
  const account = await requireAccount();
  const asked = bookSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  return passageOf(account.id, asked.data.bookId);
}
