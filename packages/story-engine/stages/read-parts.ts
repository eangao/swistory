import type { Db } from "@swistory/shared/db";
import type { JobKind } from "@swistory/shared/db/values";
import type { Book } from "../contract";
import { failureCode, type FailureCode } from "./failures";
import { isOpen, readBookAndJobs, type JobRow } from "./job";
import { codeOfPart, isPictureFree, overlaps, touchOf, type Touch } from "./parts";
import type { Asked } from "./start";

// What the review screen reads of the cover and each page, beside the book itself.

export type OpenPart = {
  /** The kind of the open job that holds this part. */
  open: JobKind | null;
  /** Why there is no picture. */
  failure: FailureCode | null;
  /** Why the last new picture did not come, where the old one was kept. */
  lastTryFailed: FailureCode | null;
  newPictureFree: boolean;
};
export type OpenParts = {
  cover: OpenPart;
  pages: (OpenPart & { pageNumber: number; wordsFailure: FailureCode | null })[];
};

/** Null when the book is not this account's. */
export async function getOpenParts({ db }: { db: Db }, asked: Asked): Promise<OpenParts | null> {
  const found = await readBookAndJobs(db, asked);
  if (!found) return null;
  const { book, jobs } = found;
  return {
    cover: openPart(book, jobs, "cover"),
    pages: book.pages.map(({ pageNumber }) => ({
      pageNumber,
      ...openPart(book, jobs, pageNumber),
      wordsFailure: wordsFailure(jobs, pageNumber),
    })),
  };
}

type Target = "cover" | number;

function openPart(book: Book, jobs: JobRow[], target: Target): OpenPart {
  const touch: Touch = target === "cover" ? { cover: true, pages: [] } : { cover: false, pages: [target] };
  const open = jobs.find((job) => isOpen(job.state) && overlaps(touchOf(job), touch));
  const state = target === "cover" ? book.cover.artState : book.pages[target - 1]?.pictureState;
  const code = lastFailure(jobs, target);
  return {
    open: open?.kind ?? null,
    failure: state === "ready" ? null : code,
    lastTryFailed: state === "ready" ? code : null,
    newPictureFree: isPictureFree(book, target, jobs),
  };
}

const codeOfJob = (job: JobRow): FailureCode | null => failureCode.nullable().parse(job.failureCode);

/** How the newest try at a picture failed. Null when it did not, or when there was none. */
function lastFailure(jobs: JobRow[], target: Target): FailureCode | null {
  for (const job of jobs) {
    const part = job.progress.parts.find((each) =>
      target === "cover" ? each.kind === "cover" : each.kind === "page" && each.number === target,
    );
    // Also in a job that is still open: each picture is saved as it is made.
    if (part?.state === "done") return null;
    // What failed before a new story was a picture of the old one.
    const isNewStory = job.progress.parts.some((each) => each.kind === "story" && each.state === "done");
    if (isOpen(job.state)) {
      if (isNewStory) return null;
      continue;
    }
    if (part?.state === "failed" || part?.state === "blocked") return codeOfPart(part);
    // The run of a single picture was lost: the job knows it, its part does not.
    const isOnlyThis = job.kind === "page_picture" || job.kind === "cover";
    if (part && isOnlyThis && job.state === "failed") return codeOfJob(job);
    if (isNewStory) return null;
    // The job ended before it came to this picture, so an earlier try is still the last one.
  }
  return null;
}

function wordsFailure(jobs: JobRow[], pageNumber: number): FailureCode | null {
  const last = jobs.find(
    ({ kind, progress }) =>
      kind === "page_words" && progress.parts.some((part) => part.kind === "words" && part.number === pageNumber),
  );
  return last?.state === "failed" ? codeOfJob(last) : null;
}
