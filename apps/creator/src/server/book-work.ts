import "server-only";
import { getDb } from "@swistory/shared/db";
import type { PriceCode } from "@swistory/shared/db/prices";
import type { CreditKind } from "@swistory/shared/db/values";
import type { Refusal, Started } from "@swistory/story-engine/stages";
import { BookStoreError, deleteBook, getBook } from "@swistory/story-engine/store";
import { hasOpenJob, type CostCode } from "@/lib/book-shown";
import { readCosts } from "./book-costs";
import { refusalOf } from "./book-edits";
import { bookFiles } from "./book-files";
import { errorCodes } from "./gate";
import {
  cancelMaking,
  continueCharacters,
  getMaking,
  getOpenParts,
  startBook,
  startCharacters,
  startCover,
  startMissingPictures,
  startNarration,
  startPagePicture,
  startPageWords,
} from "./making";
import { patientFiles } from "./patient-files";

// Starting work on a book, stopping it, and deleting it. This is where credits are spent, so a press
// is started only at the price its button showed: the price is worked out again here, by the rule the
// start itself charges by, and nothing starts when the two differ.

/** What the button said it would cost. Null: it said free. */
export type ShownCost = { credits: number; kind: CreditKind } | null;
export type WorkAnswer = {
  status:
    | "started"
    | "busy"
    | "not_switched_on"
    | "not_enough_credits"
    | "no_price"
    | "price_changed"
    | "look_again"
    | "error";
};
export type StopAnswer = { status: "stopped" | "look_again" | "error" };
export type RemoveAnswer = { status: "deleted" | "busy" | "gone" | "error" };
/** What was changed of a character. What is not given stays as the book has it. */
export type CharacterChange = { characterId: string; name?: string; description?: string };
export type ChangeAnswer = WorkAnswer | { status: "refused"; reason: string };

/** What each refusal of a start means to the screen. */
const REFUSED: Record<Refusal, WorkAnswer["status"]> = {
  busy: "busy",
  not_switched_on: "not_switched_on",
  not_enough_credits: "not_enough_credits",
  not_found: "look_again",
  wrong_state: "look_again",
  nothing_to_do: "look_again",
};

const answerTo = (started: Started): WorkAnswer => ({ status: started.ok ? "started" : REFUSED[started.reason] });

/** What `run` answers, or `error` with one code in the log. */
async function answering<T>(label: string, run: () => Promise<T>): Promise<T | { status: "error" }> {
  try {
    return await run();
  } catch (error) {
    console.error(`${label} failed:`, errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}

/** Null when what the button showed is what would be charged now, or the answer that says why not. */
async function priceRefusal(code: PriceCode | null, shown: ShownCost): Promise<WorkAnswer | null> {
  if (code === null) return shown === null ? null : { status: "price_changed" };
  const now = (await readCosts())[code as CostCode];
  if (!now) return { status: "no_price" };
  const same = shown?.credits === now.credits && shown.kind === now.kind;
  return same ? null : { status: "price_changed" };
}

/** Starts one thing at the price of `code`. */
const priced = async (
  code: PriceCode | null,
  shown: ShownCost,
  start: () => Promise<Started>,
): Promise<WorkAnswer> => (await priceRefusal(code, shown)) ?? answerTo(await start());

/** A new picture is free where `getOpenParts` says so, which is where the start charges nothing. */
async function newArt(
  accountId: string,
  bookId: string,
  target: "cover" | number,
  shown: ShownCost,
): Promise<WorkAnswer> {
  const parts = await getOpenParts({ accountId, bookId });
  const part = target === "cover" ? parts?.cover : parts?.pages.find((page) => page.pageNumber === target);
  if (!part) return { status: "look_again" };
  // The job that holds it may save a picture, and so change the price, before the start looks.
  if (part.open) return { status: "busy" };
  if (target === "cover") {
    const code = part.newPictureFree ? null : "cost:new_cover";
    return priced(code, shown, () => startCover({ accountId, bookId }));
  }
  const code = part.newPictureFree ? null : "cost:new_picture";
  return priced(code, shown, () => startPagePicture({ accountId, bookId, pageNumber: target }));
}

export const newPicture = (accountId: string, bookId: string, pageNumber: number, shown: ShownCost) =>
  answering("Starting a new picture", () => newArt(accountId, bookId, pageNumber, shown));

export const newCover = (accountId: string, bookId: string, shown: ShownCost) =>
  answering("Starting a new cover", () => newArt(accountId, bookId, "cover", shown));

export const newWords = (accountId: string, bookId: string, pageNumber: number, shown: ShownCost) =>
  answering("Starting new words", () =>
    priced("cost:rewrite", shown, () => startPageWords({ accountId, bookId, pageNumber })),
  );

export const drawPictures = (accountId: string, bookId: string) =>
  answering("Starting the missing pictures", async () =>
    answerTo(await startMissingPictures({ accountId, bookId })),
  );

export const readAloud = (accountId: string, bookId: string) =>
  answering("Starting the voices", async () => answerTo(await startNarration({ accountId, bookId })));

/** Carry on, or Try again, for the book or for its characters: whichever was last worked on. */
export const carryOn = (accountId: string, bookId: string, shown: ShownCost) =>
  answering("Carrying a book on", async (): Promise<WorkAnswer> => {
    const asked = { accountId, bookId };
    const making = await getMaking(asked);
    const next = making?.next;
    if (!making || !next || next.action === "missing_pictures") return { status: "look_again" };
    const start = making.kind === "characters" ? continueCharacters : startBook;
    return priced(next.priceCode, shown, () => start(asked));
  });

/** Draws the book again with the names and looks that differ from what it has. */
export const redrawCharacters = (accountId: string, bookId: string, given: CharacterChange[], shown: ShownCost) =>
  answering("Changing the characters", async (): Promise<ChangeAnswer> => {
    const book = await getBook(getDb(), bookId, { ownerId: accountId });
    if (!book || (book.state !== "in_review" && book.state !== "approved")) return { status: "look_again" };
    if (given.some(({ characterId }) => !book.characters.some(({ id }) => id === characterId))) {
      return { status: "look_again" };
    }
    const changes = book.characters.flatMap(({ id: characterId, ...now }) => {
      const change = given.find((each) => each.characterId === characterId);
      const [oldName, oldLook] = [now.name.trim(), now.description.trim()];
      const { name = oldName, description = oldLook } = change ?? {};
      return name !== oldName || description !== oldLook ? [{ characterId, name, description }] : [];
    });
    if (changes.length === 0) return { status: "look_again" };

    // Looked at now, so that nothing is checked for a start that cannot happen.
    const parts = await getOpenParts({ accountId, bookId });
    if (!parts || hasOpenJob({ making: await getMaking({ accountId, bookId }), parts })) return { status: "busy" };
    const texts = changes.map(({ name, description }) => `${name}\n${description}`);
    const reason = await refusalOf(accountId, bookId, texts);
    if (reason !== null) return { status: "refused", reason };

    return priced("cost:characters", shown, () => startCharacters({ accountId, bookId, changes }));
  });

/** `creditsBack` is what the question said becomes of the credits. */
export const stopBook = (accountId: string, bookId: string, creditsBack: boolean) =>
  answering("Stopping a book", async (): Promise<StopAnswer> => {
    const cancel = (await getMaking({ accountId, bookId }))?.cancel;
    if (!cancel?.allowed || cancel.creditsBack !== creditsBack) return { status: "look_again" };
    const stopped = await cancelMaking({ accountId, bookId });
    return { status: stopped.ok ? "stopped" : "look_again" };
  });

/** Deletes a book that is past `draft`: a draft is the Create screen's to remove. */
export const removeBook = (accountId: string, bookId: string) =>
  answering("Deleting a book", async (): Promise<RemoveAnswer> => {
    const book = await getBook(getDb(), bookId, { ownerId: accountId });
    if (!book || book.state === "draft") return { status: "gone" };
    const asked = { accountId, bookId };
    const [making, parts] = await Promise.all([getMaking(asked), getOpenParts(asked)]);
    if (!parts) return { status: "gone" };
    if (hasOpenJob({ making, parts })) return { status: "busy" };

    const { files, left } = patientFiles(bookFiles());
    try {
      await deleteBook(getDb(), files, book.id);
    } catch (error) {
      if (error instanceof BookStoreError && error.code === "not_found") return { status: "gone" };
      // Files are removed after the rows, so with one left the book is gone all the same.
      if (left.length === 0) throw error;
      console.error("Files of a deleted book could not be removed:", left.length, left[0]!.reason);
    }
    return { status: "deleted" };
  });
