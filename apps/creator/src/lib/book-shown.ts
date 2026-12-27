import type { PriceCode } from "@swistory/shared/db/prices";
import type { BookView } from "@swistory/story-engine/contract";
import type { Making, OpenParts } from "@swistory/story-engine/stages";
import type { BookCost } from "@/server/book-costs";

// What a screen of a book is given, and what it means. Safe in a browser: only types come from
// the server, the store, and the stages.

export type CostCode = Extract<PriceCode, `cost:${string}`>;
/** Null where no price row says. */
export type Costs = Record<CostCode, BookCost | null>;
/** `words` is null when the lookup does not find the reference. `bible` is its name. */
export type ClosingVerse = { reference: string; words: string | null; bible: string };
export type BookShown = {
  book: BookView;
  making: Making | null;
  parts: OpenParts;
  costs: Costs;
  closingVerse: ClosingVerse | null;
};

export function hasOpenJob({ making, parts }: Pick<BookShown, "making" | "parts">): boolean {
  return making?.status === "making" || parts.cover.open !== null || parts.pages.some((page) => page.open !== null);
}

/** The whole book is being made, or all of it is being drawn again for its characters. */
export function isBeingMade({ book, making }: BookShown): boolean {
  return book.state === "making" || (making?.kind === "characters" && making.status === "making");
}

/** Whether the pages can be looked at and approved while the rest is still being made. */
export function canCheckEarly(shown: BookShown): boolean {
  const story = shown.making?.steps.story?.state;
  const isWritten = shown.book.pages.length > 0 && (!story || story === "done" || story === "done_with_gaps");
  return isBeingMade(shown) && isWritten;
}

/** What `/books/<id>` shows. A draft never comes here: it goes to Create. */
export function screenOf(shown: BookShown, { check }: { check: boolean }): "making" | "review" {
  // Stopped, or failed: there is nothing to check yet.
  if (shown.book.state === "failed") return "making";
  return isBeingMade(shown) && !(check && canCheckEarly(shown)) ? "making" : "review";
}
