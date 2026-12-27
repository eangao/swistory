import type { FailureCode, Making, PictureView, StepView } from "@swistory/story-engine/stages";
import type { BookCost } from "@/server/book-costs";
import type { BookShown, CostCode } from "./book-shown";
import { costWords } from "./labels";

// What the making screen says, and what a book or its characters offer after a stop or a failure.

export const LEAVE_LINE = "You can leave this page. We keep working and the book will be in My books.";

/** What a button says. No cost means the press is free. */
export const pressWords = (label: string, cost: BookCost | null) => `${label} · ${cost ? costWords(cost) : "free"}`;

export const cancelQuestion = (creditsBack: boolean) =>
  creditsBack
    ? "Stop making this book? Your picture credits come back."
    : "Stop making this book? The pictures have started, so the picture credits do not come back. What is made so far is kept.";

const WENT_WRONG = "Something went wrong while making your book. Your picture credits came back.";
const REFUSED = "We could not make this story as it is written. Your picture credits came back.";

const FAILURES: Record<FailureCode, string> = {
  provider_down: WENT_WRONG,
  run_lost: WENT_WRONG,
  run_failed: WENT_WRONG,
  provider_problem: WENT_WRONG,
  provider_refused: REFUSED,
  picture_blocked: REFUSED,
  passage_missing: "We could not find this book's Bible passage.",
};

export const failureWords = (code: FailureCode | null) => FAILURES[code ?? "run_failed"];

export type MakingStep = {
  name: "Story written" | "Characters drawn" | "Pictures" | "Read-aloud voice";
  state: StepView["state"];
  words: string;
};

const STEP_NAMES = [
  ["story", "Story written"],
  ["characters", "Characters drawn"],
  ["pictures", "Pictures"],
  ["voice", "Read-aloud voice"],
] as const;

const STEP_WORDS: Record<StepView["state"], string> = {
  waiting: "Waiting",
  making: "Being made",
  done: "Done",
  done_with_gaps: "Done, with some missing",
};

export const stepsOf = ({ steps }: Making): MakingStep[] =>
  STEP_NAMES.flatMap(([key, name]) => {
    const step = steps[key];
    if (!step) return [];
    const { state, done, of } = step;
    const isCounted = key === "pictures" && (state === "making" || state === "done_with_gaps");
    return [{ name, state, words: isCounted ? `${done} of ${of}` : STEP_WORDS[state] }];
  });

const TILE_WORDS: Record<PictureView["state"], string> = {
  waiting: "Waiting",
  drawing: "Drawing now",
  ready: "Ready",
  failed: "Could not be made",
};

export const tileWords = (state: PictureView["state"]) => TILE_WORDS[state];

export type Next = {
  action: "carry_on" | "try_again";
  label: "Carry on" | "Try again";
  free: boolean;
  cost: BookCost | null;
};
/** Null while it is being made or when it is done. `free: false, cost: null`: the price row is missing. */
export type Ending = { message: string; reason: string | null; next: Next | null };

function nextOf({ making, costs }: BookShown): Next | null {
  const next = making?.next;
  if (!next || next.action === "missing_pictures") return null;
  const { action, priceCode } = next;
  return {
    action,
    label: action === "carry_on" ? "Carry on" : "Try again",
    free: priceCode === null,
    cost: priceCode === null ? null : costs[priceCode as CostCode],
  };
}

const STOPPED = "You stopped this book. What was made is kept.";
const STOPPED_EARLY = "You stopped this book before its pictures started. Your picture credits came back.";

/** A book that stopped or failed. */
export function endingOf(shown: BookShown): Ending | null {
  const { book, making } = shown;
  if (book.state !== "failed") return null;
  const next = nextOf(shown);
  if (making?.status === "stopped") {
    return { message: next?.action === "try_again" ? STOPPED_EARLY : STOPPED, reason: null, next };
  }
  const reason = next ? null : "This book cannot be made from this plan.";
  return { message: failureWords(making?.failureCode ?? null), reason, next };
}

/** A characters job that stopped or failed, said over the review screen. */
export function charactersEndingOf(shown: BookShown): Ending | null {
  const { making } = shown;
  if (making?.kind !== "characters" || (making.status !== "stopped" && making.status !== "failed")) return null;
  return {
    message: "Not every picture was drawn again. Some pages still show the old look.",
    reason: making.status === "failed" ? failureWords(making.failureCode) : null,
    next: nextOf(shown),
  };
}
