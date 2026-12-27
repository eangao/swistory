import "server-only";
import { getDb } from "@swistory/shared/db";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { bookChoicesSchema, type Book, type BookChoices } from "@swistory/story-engine/contract";
import { ProviderError } from "@swistory/story-engine/providers";
import { BookStoreError, createBook, deleteBook, getBook, setChoices } from "@swistory/story-engine/store";
import { PLAN_MAX, type DraftChoices, type OpenDraft } from "@/lib/create-state";
import { bookFiles } from "./book-files";
import { readBookCosts } from "./book-costs";
import { errorCodes, type Account } from "./gate";
import { startBook } from "./making";
import { checkText, namedVersion, provePassage } from "./plan";

// Saving, opening, starting, and deleting a draft (the design, sections 5 and 10). Who is asking is
// the page's or the action's to check; that the book is that account's is checked here, since the
// store does not.

type Writer = Pick<Account, "id" | "settings">;

export type SaveAnswer =
  | { status: "saved"; bookId: string }
  | { status: "started"; bookId: string }
  | { status: "gone" | "no_passage" | "error" };
export type StartAnswer =
  | { status: "declined"; reason: string }
  | { status: "started"; bookId: string }
  | { status: "gone" | "no_passage" | "changed" | "no_price" | "not_switched_on" | "not_enough_credits" | "error" };
export type DeleteAnswer = { status: "deleted" | "started" | "gone" | "error" };

const PLAN_REFUSED = "This plan is not one we can make into a children's book. Change it and try again.";

/** A save with what was stored, which is what a start goes on to check. */
type Saved = Exclude<SaveAnswer, { status: "saved" }> | { status: "saved"; bookId: string; choices: BookChoices };

const ownBook = (accountId: string, bookId: string) => getBook(getDb(), bookId, { ownerId: accountId });

/** Saves what the screen holds, as a new draft or over one. Throws when the database fails. */
async function save(account: Writer, bookId: string | null, given: DraftChoices): Promise<Saved> {
  if (bookId !== null) {
    const book = await ownBook(account.id, bookId);
    if (!book) return { status: "gone" };
    if (book.state !== "draft") return { status: "started", bookId };
  }

  const { translation } = accountSettingsSchema.parse(account.settings);
  const parsed = bookChoicesSchema.safeParse({ ...given, translation });
  if (!parsed.success || parsed.data.storyPlan.length > PLAN_MAX) return { status: "error" };
  const choices = parsed.data;

  // The browser sends the reference, so it is proved on every save.
  if (choices.scriptureRef !== null) {
    const passage = await provePassage(choices.scriptureRef, translation);
    if (!passage.found) return { status: "no_passage" };
    choices.scriptureRef = passage.reference;
  }

  if (bookId === null) {
    const book = await createBook(getDb(), account.id, choices);
    return { status: "saved", bookId: book.id, choices };
  }
  try {
    await setChoices(getDb(), bookId, choices);
  } catch (error) {
    // Started or deleted since it was read.
    if (error instanceof BookStoreError && error.code === "not_allowed") return { status: "started", bookId };
    if (error instanceof BookStoreError && error.code === "not_found") return { status: "gone" };
    throw error;
  }
  return { status: "saved", bookId, choices };
}

export async function saveChoices(account: Writer, bookId: string | null, given: DraftChoices): Promise<Saved> {
  try {
    return await save(account, bookId, given);
  } catch (error) {
    // Only the code: Drizzle's message quotes the values of the query.
    console.error("Saving a draft failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}

/** A draft to go on with, or where the address belongs instead. */
export async function openDraft(account: Writer, id: string): Promise<{ draft: OpenDraft } | { goTo: string }> {
  const book = await ownBook(account.id, id);
  if (!book) return { goTo: "/create" };
  if (book.state !== "draft") return { goTo: `/books/${book.id}` };

  const { kind, idea, storyPlan, scriptureRef, value, ageBand, pageCount, styleId } = book;
  const choices = { kind, idea, storyPlan, scriptureRef, value, ageBand, pageCount, styleId };
  const { translation } = accountSettingsSchema.parse(account.settings);
  return { draft: { id: book.id, choices, otherVersion: namedVersion(idea, translation) } };
}

/** What shapes the book. The idea does not: the book is made from the plan. */
const SHAPING = ["kind", "storyPlan", "scriptureRef", "value", "ageBand", "pageCount", "styleId"] as const;

/** Whether the draft still holds what was saved and checked. */
const isAsChecked = (book: Book, checked: BookChoices) => SHAPING.every((field) => book[field] === checked[field]);

async function start(account: Writer, bookId: string, given: DraftChoices): Promise<StartAnswer | { goTo: string }> {
  if (!(await readBookCosts())[given.pageCount]) return { status: "no_price" };

  const saved = await save(account, bookId, given);
  if (saved.status !== "saved") return saved;

  const safety = await checkText(account.id, bookId, saved.choices.storyPlan);
  if (!safety.allowed) return { status: "declined", reason: safety.reason ?? PLAN_REFUSED };

  // Read again: another tab may have saved over the draft while the check ran.
  const book = await ownBook(account.id, bookId);
  if (!book) return { status: "gone" };
  if (book.state !== "draft") return { status: "started", bookId };
  if (!isAsChecked(book, saved.choices)) return { status: "changed" };
  if (book.scriptureRef !== null && !(await provePassage(book.scriptureRef, book.translation)).found) {
    return { status: "no_passage" };
  }

  const started = await startBook({ accountId: account.id, bookId });
  if (started.ok) return { goTo: `/books/${bookId}` };
  switch (started.reason) {
    case "busy":
    case "wrong_state":
    case "nothing_to_do":
      return { status: "started", bookId };
    case "not_found":
      return { status: "gone" };
    default:
      return { status: started.reason };
  }
}

/** Create my story book: an answer for the screen, or the address of the book that started. */
export async function startDraft(
  account: Writer,
  bookId: string,
  given: DraftChoices,
): Promise<StartAnswer | { goTo: string }> {
  try {
    return await start(account, bookId, given);
  } catch (error) {
    if (error instanceof ProviderError && error.code === "provider_refused") {
      return { status: "declined", reason: PLAN_REFUSED };
    }
    console.error("Starting a book failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}

/** Removes a draft. A book past `draft` is not this screen's to remove. */
export async function removeDraft(account: Writer, bookId: string): Promise<DeleteAnswer> {
  try {
    const book = await ownBook(account.id, bookId);
    if (!book) return { status: "gone" };
    if (book.state !== "draft") return { status: "started" };
    await deleteBook(getDb(), bookFiles(), book.id);
    return { status: "deleted" };
  } catch (error) {
    if (error instanceof BookStoreError && error.code === "not_found") return { status: "gone" };
    console.error("Deleting a draft failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}
