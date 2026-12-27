import type { JobKind } from "@swistory/shared/db/values";
import type { PictureView } from "@swistory/story-engine/stages";
import type { SeenBook, SeenCover, SeenPage } from "@swistory/story-engine/store";
import type { BookCost } from "@/server/book-costs";
import { hasOpenJob, isBeingMade, type BookShown } from "./book-shown";
import { charactersEndingOf } from "./making-words";

// What the review and cover screens say of each part, and which of their buttons are on.

export type PartLabel = "Approved" | "To check" | "Being made" | "Could not be made";

/** The jobs that draw or write a part. A narration leaves what is looked at as it is. */
const CHANGING: readonly JobKind[] = ["page_picture", "page_words", "cover", "book", "characters"];

/** Those of them that bring a new picture. */
const DRAWING: readonly JobKind[] = ["page_picture", "cover", "book", "characters"];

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

const heldOf = (shown: BookShown, target: "cover" | number) =>
  target === "cover" ? coverHeld(shown) : pageHeld(shown, target);

/** While the whole book is open every part is held by it, so its own state says more. */
const isHeldBy = ({ open, made }: Held, jobs: readonly JobKind[]) =>
  made ? made === "waiting" || made === "drawing" : open !== null && jobs.includes(open);

function labelOf(held: Held): PartLabel {
  if (isHeldBy(held, CHANGING)) return "Being made";
  if (held.approved) return "Approved";
  return held.ready ? "To check" : "Could not be made";
}

/** A new picture is on its way. The old one, if there is one, stays until then. */
export const isPictureComing = (shown: BookShown, target: "cover" | number) => isHeldBy(heldOf(shown, target), DRAWING);

/** While the whole book is open a ready picture may be approved; at any other time an open job holds it. */
const isAtRest = ({ ready, open, made }: Held) => ready && (made ? made === "ready" : open === null);

export const pageLabel = (shown: BookShown, pageNumber: number) => labelOf(pageHeld(shown, pageNumber));

export const coverLabel = (shown: BookShown) => labelOf(coverHeld(shown));

/** The cover counts as one. */
export function progressOf({ book }: BookShown): { approved: number; of: number } {
  const parts = [book.cover, ...book.pages];
  return { approved: parts.filter((part) => part.approved).length, of: parts.length };
}

/** The next page after `after`, round to the start, that is "To check" and can be approved now. */
export function firstToCheck(shown: BookShown, after = 0): number | null {
  const count = shown.book.pages.length;
  const inTurn = Array.from({ length: count }, (_, index) => ((after + index) % count) + 1);
  const canCheck = (pageNumber: number) =>
    pageLabel(shown, pageNumber) === "To check" && canApprovePage(shown, pageNumber, false);
  return inTurn.find(canCheck) ?? null;
}

/** Ready to check, or approved. A screen left open can read a book that is neither any more. */
const isMade = ({ book }: BookShown) => book.state === "in_review" || book.state === "approved";

/** A page can also be approved while the rest of the book is still being made. */
const takesPageApprovals = (shown: BookShown) => isMade(shown) || shown.book.state === "making";

/** Words, labels, and a new picture: not while the book is being made, or a job holds the page. */
export const canChange = (shown: BookShown, pageNumber: number) =>
  isMade(shown) && !isBeingMade(shown) && pageHeld(shown, pageNumber).open === null;

export const canApprovePage = (shown: BookShown, pageNumber: number, unsaved: boolean) =>
  !unsaved && takesPageApprovals(shown) && isAtRest(pageHeld(shown, pageNumber));

/** Never without the titled picture: a title nobody was shown would be printed. */
export const canApproveCover = (shown: BookShown, unsaved: boolean) =>
  !unsaved && isMade(shown) && shown.book.cover.titled !== null && isAtRest(coverHeld(shown));

export function canApproveAll(shown: BookShown, unsaved: boolean): boolean {
  const { pages } = shown.book;
  if (hasOpenJob(shown) || isBeingMade(shown) || pages.length === 0) return false;
  return canApproveCover(shown, unsaved) && pages.every((page) => canApprovePage(shown, page.pageNumber, unsaved));
}

/** Why a page cannot be approved now. Null when it can. */
export function approveHint(shown: BookShown, pageNumber: number, unsaved: boolean): string | null {
  if (canApprovePage(shown, pageNumber, unsaved)) return null;
  const held = pageHeld(shown, pageNumber);
  if (unsaved) return "Save what you typed, or put it back, before you approve this page.";
  if (!takesPageApprovals(shown)) return "You can approve this page when the book is ready to check.";
  if (isHeldBy(held, CHANGING)) return "You can approve this page when it is ready.";
  if (!held.ready) return "You can approve this page once it has a picture.";
  // Its picture in this job failed, and the job may still be carried on.
  if (held.made) return "This page still shows the old picture. You can approve it once the other pictures are done.";
  return "The read-aloud voice of this page is being made. You can approve the page in a moment.";
}

/** Why the cover cannot be approved now. Null when it can. */
export function approveCoverHint(shown: BookShown, unsaved: boolean): string | null {
  if (canApproveCover(shown, unsaved)) return null;
  const held = coverHeld(shown);
  if (unsaved) return "Save what you typed, or put it back, before you approve the cover.";
  if (isHeldBy(held, CHANGING)) return "You can approve the cover when it is ready.";
  if (!isMade(shown)) return "You can approve the cover when the book is ready to check.";
  if (!held.ready) return "You can approve the cover once it has a picture.";
  if (shown.book.cover.titled === null) return "The title is not on the cover yet.";
  // Its picture in this job failed, and the job may still be carried on.
  return "The cover still shows the old picture. You can approve it once the other pictures are done.";
}

/** The title, its place, and a new cover: not while the book is being made, or a job holds the cover. */
export const canChangeCover = (shown: BookShown) =>
  isMade(shown) && !isBeingMade(shown) && coverHeld(shown).open === null;

/** Why the whole book cannot be approved now. Null when it can. */
export function approveAllHint(shown: BookShown, unsaved: boolean): string | null {
  if (canApproveAll(shown, unsaved)) return null;
  if (unsaved) return "Save what you typed, or put it back, first.";
  if (hasOpenJob(shown) || isBeingMade(shown)) return "Something is still being made for this book.";
  const isReady = coverHeld(shown).ready && shown.book.pages.every((page) => pageHeld(shown, page.pageNumber).ready);
  return isReady ? "The title is not on the cover yet." : "Every page and the cover need a picture first.";
}

// What an approval sends: what is on the screen, and of a picture only which one it is.

const fileSeen = (file: { key: string } | null) => file && { key: file.key };

export const seenPage = ({ text, tapTarget, picture }: BookShown["book"]["pages"][number]): SeenPage => ({
  text,
  tapTarget,
  picture: fileSeen(picture),
});

export const seenCover = ({ book: { title, cover } }: BookShown): SeenCover => ({
  title,
  cover: {
    titlePosition: cover.titlePosition,
    showReference: cover.showReference,
    art: fileSeen(cover.art),
    titled: fileSeen(cover.titled),
  },
});

export const seenBook = (shown: BookShown): SeenBook => ({ ...seenCover(shown), pages: shown.book.pages.map(seenPage) });

/** Whether the screen has the title drawn on the cover now. */
export function needsTitle(shown: BookShown): boolean {
  const { cover } = shown.book;
  const { ready, open } = coverHeld(shown);
  return isMade(shown) && ready && open === null && cover.titled === null;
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

/** The last new picture failed and the old one was kept. */
export function lastTryWords(shown: BookShown, target: "cover" | number): string | null {
  const part = target === "cover" ? shown.parts.cover : shown.parts.pages[target - 1];
  if (!part?.lastTryFailed || isPictureComing(shown, target)) return null;
  // A redraw of the whole book for its characters is charged as one, so no credit came back for this picture.
  const wasRedraw = part.newPictureFree || charactersEndingOf(shown) !== null;
  return `The new picture could not be made.${wasRedraw ? "" : " Your picture credit came back."}`;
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
