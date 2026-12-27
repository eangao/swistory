import "server-only";
import type { z } from "zod";
import { getDb, type Db } from "@swistory/shared/db";
import { lookUpPassage } from "@swistory/story-engine/bible";
import { type Book, type FileRef, pageTextFor, storyDraftSchema, tapTargetSchema } from "@swistory/story-engine/contract";
import { ProviderError } from "@swistory/story-engine/providers";
import { getOpenParts, type OpenParts } from "@swistory/story-engine/stages";
import { getBook, lockBook, setPageWords, setQuestions, setTapTarget, setTitle } from "@swistory/story-engine/store";
import { TRANSLATION_LABELS } from "@/lib/labels";
import { drawTitle, removeTitles } from "./cover-title";
import { errorCodes } from "./gate";
import { startNarration } from "./making";
import { checkText } from "./plan";

// What a grown-up changes by hand: a page's words and tap label, the questions, and the title. Each
// is checked for safety with no transaction open, then saved under the book's lock. Nothing is saved
// while a job holds that part of the book. And the passage a Bible story comes from, to read beside it.

export type EditAnswer =
  | { status: "refused"; reason: string }
  | { status: "saved" | "busy" | "look_again" | "gone" | "error" };

export type PassageAnswer =
  | { status: "found"; reference: string; bible: string; text: string; absent: string[] }
  | { status: "not_found" | "error" };

const NOT_ALLOWED = "These words are not ones we can put in a children's book. Change them and try again.";

/** Why words that were typed cannot go in a book, or null. Throws when they could not be checked. */
export async function refusalOf(accountId: string, bookId: string, texts: string[]): Promise<string | null> {
  try {
    const checks = await Promise.all(texts.map((text) => checkText(accountId, bookId, text)));
    const refused = checks.find((check) => !check.allowed);
    return refused ? (refused.reason ?? NOT_ALLOWED) : null;
  } catch (error) {
    if (error instanceof ProviderError && error.code === "provider_refused") return NOT_ALLOWED;
    throw error;
  }
}

type Edit<T> = {
  /** What the contract takes for this book. */
  schema: (book: Book) => z.ZodType<T>;
  /** Each text of it that is checked for safety. */
  texts: (value: T) => string[];
  /** Whether what is changed is in the book. */
  isThere?: (book: Book) => boolean;
  /** Whether an open job holds what is changed. */
  isHeld: (parts: OpenParts, book: Book) => boolean;
  /** `book` is as read under the lock. */
  write: (tx: Db, book: Book, value: T) => Promise<unknown>;
};

/** Why nothing can be saved over `book` as it is now, or null. */
async function whyNot<T>(db: Db, book: Book, { isThere, isHeld }: Edit<T>): Promise<"look_again" | "busy" | null> {
  const isMade = book.state === "in_review" || book.state === "approved";
  if (!isMade || (isThere && !isThere(book))) return "look_again";
  const parts = await getOpenParts({ db }, { accountId: book.ownerId, bookId: book.id });
  return !parts || isHeld(parts, book) ? "busy" : null;
}

async function edit<T>(accountId: string, bookId: string, typed: unknown, change: Edit<T>): Promise<EditAnswer> {
  const { schema, texts, write } = change;
  const owner = { ownerId: accountId };
  try {
    const read = await getBook(getDb(), bookId, owner);
    if (!read) return { status: "gone" };
    const asked = schema(read).safeParse(typed);
    if (!asked.success) return { status: "error" };
    // Looked at now, so that nothing is checked for a save that cannot happen, and again under the lock.
    const early = await whyNot(getDb(), read, change);
    if (early) return { status: early };

    const reason = await refusalOf(accountId, read.id, texts(asked.data));
    if (reason !== null) return { status: "refused", reason };

    return await getDb().transaction(async (tx): Promise<EditAnswer> => {
      const book = await lockBook(tx, read.id, owner);
      if (!book) return { status: "gone" };
      const late = await whyNot(tx, book, change);
      if (late) return { status: late };
      await write(tx, book, asked.data);
      return { status: "saved" };
    });
  } catch (error) {
    console.error("Saving a change by hand failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}

const pageOf = (book: Book, pageId: string) => book.pages.find((page) => page.id === pageId);

/** The parts of an edit to one page. */
const onPage = (pageId: string) => ({
  isThere: (book: Book) => pageOf(book, pageId) !== undefined,
  isHeld: ({ pages }: OpenParts, book: Book) =>
    pages.some((part) => part.pageNumber === pageOf(book, pageId)?.pageNumber && part.open !== null),
});

/** Saves a page's words, then asks for its voice anew, which is free. */
export async function saveWords(accountId: string, bookId: string, pageId: string, text: string): Promise<EditAnswer> {
  let pageNumber = 0;
  const answer = await edit(accountId, bookId, text, {
    ...onPage(pageId),
    schema: (book) => pageTextFor(book.ageBand),
    texts: (words) => [words],
    write: (tx, book, words) => {
      pageNumber = pageOf(book, pageId)!.pageNumber;
      return setPageWords(tx, pageId, words);
    },
  });
  if (answer.status !== "saved") return answer;
  // The words are saved whatever becomes of the voice: a screen offers to make the missing ones.
  try {
    await startNarration({ accountId, bookId, pageNumber });
  } catch (error) {
    console.error("Starting a page's voice failed:", errorCodes(error)[0] ?? "unknown");
  }
  return answer;
}

/** Saves what the child is shown on a tap. The object and its spot stay. */
export function saveTapLabel(accountId: string, bookId: string, pageId: string, label: string): Promise<EditAnswer> {
  return edit(accountId, bookId, label.trim(), {
    ...onPage(pageId),
    schema: () => tapTargetSchema.shape.label,
    texts: (value) => [value],
    write: (tx, book, value) => setTapTarget(tx, pageId, { ...pageOf(book, pageId)!.tapTarget, label: value }),
  });
}

/** Saves the Talk about it questions. Nothing needs a new approval. */
export function saveQuestions(accountId: string, bookId: string, questions: string[]): Promise<EditAnswer> {
  return edit(accountId, bookId, questions.map((question) => question.trim()), {
    schema: () => storyDraftSchema.shape.questions,
    texts: (values) => values,
    // A new look for the characters writes the whole book over, and holds every part of it.
    isHeld: ({ cover }) => cover.open === "characters",
    write: (tx, book, values) => setQuestions(tx, book.id, values),
  });
}

/** Saves the title, then draws it on the cover. */
export async function saveTitle(accountId: string, bookId: string, title: string): Promise<EditAnswer> {
  let unused: FileRef[] = [];
  const answer = await edit(accountId, bookId, title.trim(), {
    schema: () => storyDraftSchema.shape.title,
    texts: (value) => [value],
    isHeld: ({ cover }) => cover.open !== null,
    write: async (tx, book, value) => {
      unused = await setTitle(tx, book.id, value);
    },
  });
  if (answer.status !== "saved") return answer;
  await removeTitles(unused);
  // A title that cannot be drawn now is still saved: a screen draws the missing picture later.
  await drawTitle(accountId, bookId);
  return answer;
}

/** The words of a Bible story's passage, from the lookup. */
export async function passageOf(accountId: string, bookId: string): Promise<PassageAnswer> {
  try {
    const book = await getBook(getDb(), bookId, { ownerId: accountId });
    if (book?.kind !== "bible" || !book.scriptureRef) return { status: "not_found" };
    const passage = await lookUpPassage(book.scriptureRef, book.translation);
    if (!passage.found) return { status: "not_found" };
    const { reference, translation, text, absent } = passage;
    return { status: "found", reference, bible: TRANSLATION_LABELS[translation], text, absent };
  } catch (error) {
    console.error("Reading a passage failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}
