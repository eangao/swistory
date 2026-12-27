import type { JobKind } from "@swistory/shared/db/values";
import type { PictureView } from "@swistory/story-engine/stages";
import type { BookCost } from "@/server/book-costs";
import { hasOpenJob, isBeingMade, type BookShown } from "./book-shown";

// What the review and cover screens say of each part, and which of their buttons are on.

export type PartLabel = "Approved" | "To check" | "Being made" | "Could not be made";

/** The jobs that draw or write a part. A narration leaves what is looked at as it is. */
const CHANGING: readonly JobKind[] = ["page_picture", "page_words", "cover", "book", "characters"];

/** One page, or the cover, as the rules see it. */
type Held = {
  ready: boolean;
  approved: boolean;
  open: JobKind | null;
  /** Its state in the job that makes the whole book or draws it again. Null when no such job is open. */
  made: PictureView["state"] | null;
};

function madeState(shown: BookShown, state: PictureView["state"] | undefined) {
  return isBeingMade(shown) ? (state ?? "waiting") : null;
}

function pageHeld(shown: BookShown, pageNumber: number): Held {
  const page = shown.book.pages[pageNumber - 1];
  return {
    ready: page?.pictureState === "ready" && page.picture !== null,
    approved: page?.approved ?? false,
    open: shown.parts.pages[pageNumber - 1]?.open ?? null,
    made: madeState(shown, shown.making?.pages[pageNumber - 1]?.state),
  };
}

function coverHeld(shown: BookShown): Held {
  const { cover } = shown.book;
  return {
    ready: cover.artState === "ready" && cover.art !== null,
    approved: cover.approved,
    open: shown.parts.cover.open,
    made: madeState(shown, shown.making?.cover.state),
  };
}

function labelOf({ ready, approved, open, made }: Held): PartLabel {
  // While the whole book is open every part is held by it, so its own state says more.
  const isBeingDone = made ? made === "waiting" || made === "drawing" : open !== null && CHANGING.includes(open);
  if (isBeingDone) return "Being made";
  if (approved) return "Approved";
  return ready ? "To check" : "Could not be made";
}

/** While the whole book is open a ready picture may be approved; at any other time an open job holds it. */
const isAtRest = ({ ready, open, made }: Held) => ready && (made ? made === "ready" : open === null);

export const pageLabel = (shown: BookShown, pageNumber: number) => labelOf(pageHeld(shown, pageNumber));

export const coverLabel = (shown: BookShown) => labelOf(coverHeld(shown));

/** The cover counts as one. */
export function progressOf({ book }: BookShown): { approved: number; of: number } {
  const parts = [book.cover, ...book.pages];
  return { approved: parts.filter((part) => part.approved).length, of: parts.length };
}

/** The next page "To check" after `after`, round to the start. */
export function firstToCheck(shown: BookShown, after = 0): number | null {
  const count = shown.book.pages.length;
  const inTurn = Array.from({ length: count }, (_, index) => ((after + index) % count) + 1);
  return inTurn.find((pageNumber) => pageLabel(shown, pageNumber) === "To check") ?? null;
}

/** Words, labels, and a new picture: not while the book is being made, or a job holds the page. */
export const canChange = (shown: BookShown, pageNumber: number) =>
  !isBeingMade(shown) && pageHeld(shown, pageNumber).open === null;

export const canApprovePage = (shown: BookShown, pageNumber: number, unsaved: boolean) =>
  !unsaved && isAtRest(pageHeld(shown, pageNumber));

/** Never without the titled picture: a title nobody was shown would be printed. */
export const canApproveCover = (shown: BookShown, unsaved: boolean) =>
  !unsaved && shown.book.cover.titled !== null && isAtRest(coverHeld(shown));

export function canApproveAll(shown: BookShown, unsaved: boolean): boolean {
  const { pages } = shown.book;
  if (hasOpenJob(shown) || isBeingMade(shown) || pages.length === 0) return false;
  return canApproveCover(shown, unsaved) && pages.every((page) => canApprovePage(shown, page.pageNumber, unsaved));
}

/** Whether the screen has the title drawn on the cover now. */
export function needsTitle(shown: BookShown): boolean {
  const { state, cover } = shown.book;
  const isMade = state === "in_review" || state === "approved";
  const { ready, open } = coverHeld(shown);
  return isMade && ready && open === null && cover.titled === null;
}

/** Read mode plays any narration that fits the words, in any voice. */
export function needsVoices(shown: BookShown): boolean {
  if (hasOpenJob(shown) || isBeingMade(shown)) return false;
  return shown.book.pages.some((page) => page.narrations.every((narration) => narration.stale));
}

/** No cost and not free: the price row is missing. */
export function newPictureCost(shown: BookShown, target: "cover" | number): { free: boolean; cost: BookCost | null } {
  const part = target === "cover" ? shown.parts.cover : shown.parts.pages[target - 1];
  const free = part?.newPictureFree ?? false;
  const code = target === "cover" ? "cost:new_cover" : "cost:new_picture";
  return { free, cost: free ? null : shown.costs[code] };
}

export const START_WORDS: Record<
  "busy" | "not_switched_on" | "not_enough_credits" | "no_price" | "price_changed" | "error",
  string
> = {
  busy: "Something is still being made for this page. Try again in a moment.",
  not_switched_on: "Making books is not switched on here yet.",
  not_enough_credits: "You do not have enough picture credits.",
  no_price: "Prices are not set up yet",
  price_changed: "The price of this has changed. Please look at the button again.",
  error: "Something went wrong. Try again.",
};
