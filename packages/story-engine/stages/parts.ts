import type { PriceCode } from "@swistory/shared/db/prices";
import type { JobKind, JobState, StageKind } from "@swistory/shared/db/values";
import type { Book, Page, PageCount } from "../contract";
import type { FailureCode } from "./failures";
import { newPart, type CharacterChange, type Part, type PartKind, type Progress } from "./progress";

// What a job is made of, and what may follow it. Nothing here reads or writes anything.

export type Phase = StageKind;
/** The order the parts are made in. The cover comes before the pages, so My books has a picture early. */
export const PHASES: readonly Phase[] = ["story", "characters", "cover", "pictures", "voice"];

const PHASE_OF: Record<PartKind, Phase> = {
  story: "story",
  check: "story",
  words: "story",
  character: "characters",
  cover: "cover",
  page: "pictures",
  voice: "voice",
};
export const phaseOf = (part: Part): Phase => PHASE_OF[part.kind];

export const bookPrice = (pageCount: PageCount): PriceCode => `cost:book:${pageCount}`;

export const isMissing = {
  narration: (page: Page, voiceId: string): boolean =>
    !page.narrations.some((narration) => narration.voiceId === voiceId && !narration.stale),
};

/** Every picture and voice that is not there, once there is a story. */
export function partsAfterStory(book: Book, voiceId: string): Part[] {
  const characters = [...book.characters].sort((a, b) => a.position - b.position);
  return [
    ...characters.filter((c) => c.referenceState !== "ready").map((c) => newPart("character", c.position)),
    ...(book.cover.artState === "ready" ? [] : [newPart("cover")]),
    ...book.pages.filter((p) => p.pictureState !== "ready").map((p) => newPart("page", p.pageNumber)),
    ...book.pages.filter((p) => isMissing.narration(p, voiceId)).map((p) => newPart("voice", p.pageNumber)),
  ];
}

const storyParts = (book: Book): Part[] =>
  book.kind === "bible" ? [newPart("story"), newPart("check")] : [newPart("story")];

export function partsLeft(book: Book, voiceId: string): Part[] {
  if (book.pages.length === 0) return storyParts(book);
  const check = book.kind === "bible" && book.faithfulness === null ? [newPart("check")] : [];
  return [...check, ...partsAfterStory(book, voiceId)];
}

export function missingPictures(book: Book): Part[] {
  return [
    ...(book.cover.artState === "ready" ? [] : [newPart("cover")]),
    ...book.pages.filter((p) => p.pictureState !== "ready").map((p) => newPart("page", p.pageNumber)),
  ];
}

export type PastJob = {
  id: string;
  kind: JobKind;
  state: JobState;
  failureCode: string | null;
  pageId: string | null;
  progress: Progress;
};

export type NextJob = {
  action: "new" | "carry_on" | "try_again";
  parts: Part[];
  priceCode: PriceCode | null;
  /** Null when a price is to be charged: the start fills in the new job's id. */
  chargedJobId: string | null;
  picturesStarted: boolean;
  changes: CharacterChange[];
};

/**
 * The saved story cannot be drawn when a character in it was refused or blocked, since the same
 * description would be sent again. And a job that was to write a new one but did not save it
 * leaves that old story still in the book.
 */
const needsNewStory = (last: PastJob): boolean =>
  last.progress.parts.some(
    (part) =>
      (part.kind === "story" && part.state !== "done") ||
      (part.kind === "character" &&
        (part.state === "blocked" || (part.state === "failed" && part.code === "provider_refused"))),
  );

/** `last` is the last whole `book` job. Null: no book job may start. */
export function nextBookJob(book: Book, last: PastJob | null, voiceId: string): NextJob | null {
  if (book.state === "draft") {
    const parts = partsLeft(book, voiceId);
    const priceCode = bookPrice(book.pageCount);
    return { action: "new", parts, priceCode, chargedJobId: null, picturesStarted: false, changes: [] };
  }
  // Trying again cannot find a passage that is not there.
  if (book.state !== "failed" || last?.failureCode === "passage_missing") return null;

  // A cancel loses nothing made, so a carry on makes only what is not there.
  if (last?.state === "cancelled" && last.progress.picturesStarted) {
    const parts = partsLeft(book, voiceId);
    const { chargedJobId } = last.progress;
    return { action: "carry_on", parts, priceCode: null, chargedJobId, picturesStarted: true, changes: [] };
  }
  const parts = last && needsNewStory(last) ? storyParts(book) : partsLeft(book, voiceId);
  const priceCode = parts.length > 0 ? bookPrice(book.pageCount) : null;
  return { action: "try_again", parts, priceCode, chargedJobId: null, picturesStarted: false, changes: [] };
}

/** `last` is the last `characters` job. Its own list is copied: "missing" cannot tell an old look from a new one. */
export function nextCharactersJob(last: PastJob | null): NextJob | null {
  if (!last || (last.state !== "failed" && last.state !== "cancelled")) return null;
  const { parts, picturesStarted, chargedJobId, changes } = last.progress;
  const again = (part: Part) => newPart(part.kind, part.number);

  if (last.state === "cancelled" && picturesStarted) {
    return {
      action: "carry_on",
      parts: parts.map((part) => (part.state === "done" ? part : again(part))),
      priceCode: null,
      chargedJobId,
      picturesStarted: true,
      changes,
    };
  }
  return {
    action: "try_again",
    parts: parts.map(again),
    priceCode: "cost:characters",
    chargedJobId: null,
    picturesStarted: false,
    changes,
  };
}

/** What a job holds while it is open, so that two never work on the same thing. */
export type Touch = "everything" | { cover: boolean; pages: "all" | number[] };

export function touchOf({ kind, pageId, progress }: Pick<PastJob, "kind" | "pageId" | "progress">): Touch {
  if (kind === "characters" || (kind === "book" && progress.mode === "whole")) return "everything";
  if (kind === "narration" && pageId === null) return { cover: false, pages: "all" };
  const pages = progress.parts.flatMap((part) => (part.kind !== "character" && part.number ? [part.number] : []));
  return { cover: progress.parts.some((part) => part.kind === "cover"), pages: [...new Set(pages)] };
}

export function overlaps(a: Touch, b: Touch): boolean {
  if (a === "everything" || b === "everything") return true;
  if (a.cover && b.cover) return true;
  if (a.pages === "all") return b.pages === "all" || b.pages.length > 0;
  if (b.pages === "all") return a.pages.length > 0;
  const others = b.pages;
  return a.pages.some((page) => others.includes(page));
}

/** A new picture is free where there is none, and where a redraw that was paid for never arrived. */
export function isPictureFree(book: Book, target: "cover" | number, jobsNewestFirst: PastJob[]): boolean {
  const state =
    target === "cover" ? book.cover.artState : book.pages.find((p) => p.pageNumber === target)?.pictureState;
  if (state !== "ready") return true;

  for (const job of jobsNewestFirst) {
    const part = job.progress.parts.find((p) =>
      target === "cover" ? p.kind === "cover" : p.kind === "page" && p.number === target,
    );
    if (part?.state === "done") return false;
    if (job.kind === "characters" && job.state === "done" && (part?.state === "failed" || part?.state === "blocked")) {
      return true;
    }
  }
  return false;
}

export const codeOfPart = (part: Part | undefined): FailureCode | null => {
  if (!part) return null;
  if (part.state === "blocked") return "picture_blocked";
  return part.code ?? "run_failed";
};

/** Asked once a phase has been worked through: the code to fail the job with, or null to go on. */
export function judge(
  phase: Phase,
  job: { kind: JobKind; progress: Progress },
  readyPages: number,
): FailureCode | null {
  const { kind, progress } = job;
  const parts = progress.parts.filter((part) => phaseOf(part) === phase);
  const broken = (list: Part[]) => list.find((part) => part.state === "failed" || part.state === "blocked");
  const noneDone = (list: Part[]) => !list.some((part) => part.state === "done");

  switch (phase) {
    case "story":
    case "characters":
      return codeOfPart(broken(parts));
    case "cover":
      return kind === "cover" ? codeOfPart(broken(parts)) : null;
    case "pictures":
      if (kind === "book" && progress.mode === "missing_pictures") {
        // Its cover counts too: the job fails only when none of its pictures could be made.
        return noneDone(progress.parts) ? codeOfPart(broken(progress.parts)) : null;
      }
      if (kind === "book") return readyPages === 0 ? codeOfPart(broken(parts)) : null;
      if (kind === "characters") return noneDone(parts) ? codeOfPart(broken(parts)) : null;
      return kind === "page_picture" ? codeOfPart(broken(parts)) : null;
    case "voice":
      return kind === "narration" && noneDone(parts) ? codeOfPart(broken(parts)) : null;
  }
}
