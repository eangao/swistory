import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import type { Db } from "@swistory/shared/db";
import type { PriceCode } from "@swistory/shared/db/prices";
import { accounts } from "@swistory/shared/db/schema";
import type { JobState, PictureState } from "@swistory/shared/db/values";
import type { FileStore } from "@swistory/shared/storage";
import { eq } from "drizzle-orm";
import type { Book, FileRef } from "../contract";
import { failureCode, type FailureCode } from "./failures";
import { isOpen, readBookAndJobs, type JobRow } from "./job";
import { isMissing, missingPictures, nextBookJob, nextCharactersJob } from "./parts";
import type { Part, PartKind, PartState, Progress } from "./progress";
import type { Asked } from "./start";

// What the making screen reads. Values only, never words of the book: the screen writes its own.

export type StepView = { state: "waiting" | "making" | "done" | "done_with_gaps"; done: number; of: number };
/** The address is new at every read; the key stays the same as long as the picture does. */
export type PictureView = {
  state: "waiting" | "drawing" | "ready" | "failed";
  picture: { key: string; url: string } | null;
};
export type Making = {
  jobId: string;
  kind: "book" | "characters";
  mode: Progress["mode"];
  status: "making" | "stopped" | "failed" | "done";
  failureCode: FailureCode | null;
  /** Null: this job has no such step. */
  steps: { story: StepView | null; characters: StepView | null; pictures: StepView | null; voice: StepView | null };
  cover: PictureView;
  pages: (PictureView & { pageNumber: number })[];
  cancel: { allowed: boolean; creditsBack: boolean };
  /** A null price is free. */
  next: { action: "carry_on" | "try_again" | "missing_pictures"; priceCode: PriceCode | null } | null;
};

const ADDRESS_SECONDS = 60 * 60;

const STATUS: Record<JobState, Making["status"]> = {
  queued: "making",
  running: "making",
  cancelled: "stopped",
  failed: "failed",
  done: "done",
};

type Shown = PictureView["state"];
/** Why a picture could not be made is not for the grown-up: failed and blocked look the same. */
const SHOWN: Record<PartState | PictureState, Shown> = {
  waiting: "waiting",
  making: "drawing",
  done: "ready",
  ready: "ready",
  failed: "failed",
  blocked: "failed",
};

type MakingJob = JobRow & { kind: Making["kind"] };
const isMakingJob = (job: JobRow): job is MakingJob => job.kind === "book" || job.kind === "characters";

/** The newest `book` or `characters` job. Null when the book is not this account's or has had none. */
export async function getMaking({ db, files }: { db: Db; files: FileStore }, asked: Asked): Promise<Making | null> {
  const found = await readBookAndJobs(db, asked);
  const job = found?.jobs.find(isMakingJob);
  if (!found || !job) return null;
  const { book } = found;
  const { id: jobId, kind, state, progress } = job;
  const { cover, pages, ...steps } = isUnwritten(job) ? viewWithoutStory(job, book) : viewOf(job, book);

  const withPicture = async (shown: Shown, file: FileRef | null | undefined): Promise<PictureView> => {
    if (shown !== "ready" || !file) return { state: shown, picture: null };
    const url = await files.urlFor(file.key, { expiresInSeconds: ADDRESS_SECONDS });
    return { state: shown, picture: { key: file.key, url } };
  };
  return {
    jobId,
    kind,
    mode: progress.mode,
    status: STATUS[state],
    failureCode: failureCode.nullable().parse(job.failureCode),
    steps,
    cover: await withPicture(cover, book.cover.art),
    pages: await Promise.all(
      pages.map(async (shown, index) => ({
        pageNumber: index + 1,
        ...(await withPicture(shown, book.pages[index]?.picture)),
      })),
    ),
    cancel: {
      allowed: isOpen(state),
      creditsBack: isOpen(state) && progress.chargedJobId !== null && !progress.picturesStarted,
    },
    next: isOpen(state) ? null : await nextOf(db, job, book),
  };
}

type View = Making["steps"] & { cover: Shown; pages: Shown[] };

const partOf = (job: JobRow, kind: PartKind, number: number | null = null): Part | undefined =>
  job.progress.parts.find((part) => part.kind === kind && part.number === number);

/** The job is to write a story and has not. The book may still hold the old one, with its pictures. */
function isUnwritten(job: JobRow): boolean {
  const story = partOf(job, "story");
  return story !== undefined && story.state !== "done";
}

function viewWithoutStory(job: JobRow, { kind, pageCount }: Book): View {
  const nothing = (of: number): StepView => ({ state: "waiting", done: 0, of });
  const story = SHOWN[partOf(job, "story")!.state];
  return {
    story: storyStep(job, kind === "bible" ? [story, "waiting"] : [story]),
    characters: nothing(0),
    pictures: nothing(pageCount + 1),
    voice: nothing(pageCount),
    cover: "waiting",
    pages: Array.from({ length: pageCount }, () => "waiting"),
  };
}

/** Counted from the book, so a carry on shows what was already there; a characters job by its own parts. */
function viewOf(job: MakingJob, book: Book): View {
  const picture = (kind: PartKind, number: number | null, inBook: PictureState): Shown => {
    const part = partOf(job, kind, number);
    // Until its new picture is saved, a picture to be redrawn is the old one.
    if (part && job.kind === "characters") return SHOWN[part.state];
    // It failed in an earlier job, and this one has not come to it yet.
    const isToCome = isOpen(job.state) && part?.state === "waiting";
    if (isToCome && (inBook === "failed" || inBook === "blocked")) return "waiting";
    return SHOWN[inBook];
  };
  const cover = picture("cover", null, book.cover.artState);
  const pages = book.pages.map((page) => picture("page", page.pageNumber, page.pictureState));
  const all = { story: null, characters: null, pictures: stepOf(job, [cover, ...pages]), voice: null, cover, pages };

  if (job.kind === "characters") {
    const parts = job.progress.parts.filter((part) => part.kind === "character");
    return { ...all, characters: stepOf(job, parts.map((part) => SHOWN[part.state])) };
  }
  if (job.progress.mode === "missing_pictures") return all;

  const check = book.faithfulness ? "ready" : SHOWN[partOf(job, "check")?.state ?? "waiting"];
  const voices = book.pages.map((page): Shown => {
    if (!isMissing.narration(page, job.progress.voiceId)) return "ready";
    const state = partOf(job, "voice", page.pageNumber)?.state ?? "waiting";
    // It was read, and the words have changed since.
    return state === "done" ? "failed" : SHOWN[state];
  });
  return {
    ...all,
    story: storyStep(job, book.kind === "bible" ? ["ready", check] : ["ready"]),
    characters: stepOf(job, book.characters.map((each) => picture("character", each.position, each.referenceState))),
    voice: stepOf(job, voices),
  };
}

function stepOf({ state: jobState }: JobRow, things: Shown[]): StepView {
  const has = (state: Shown) => things.includes(state);
  const done = things.filter((state) => state === "ready").length;
  const isBegun = things.some((state) => state !== "waiting");

  let state: StepView["state"] = "done_with_gaps";
  if (!isBegun) state = "waiting";
  else if (done === things.length) state = "done";
  else if (isOpen(jobState) && (has("drawing") || has("waiting"))) state = "making";
  return { state, done, of: things.length };
}

/** One thing to the grown-up, although a Bible story is written and then checked. */
function storyStep(job: JobRow, things: Shown[]): StepView {
  const { state } = stepOf(job, things);
  return { state, done: state === "done" ? 1 : 0, of: 1 };
}

/** What the grown-up can do now that the job has ended. The starts ask the same rules. */
async function nextOf(db: Db, job: MakingJob, book: Book): Promise<Making["next"]> {
  const isWhole = job.kind === "book" && job.progress.mode === "whole";
  if (isWhole && book.state === "failed") {
    // The account's voice as it is now, as the next job will take it: it may be another by now.
    const [account] = await db.select({ settings: accounts.settings }).from(accounts).where(eq(accounts.id, book.ownerId));
    const { voiceId } = accountSettingsSchema.parse(account?.settings ?? {});
    return actionOf(nextBookJob(book, job, voiceId));
  }
  const again = job.kind === "characters" ? actionOf(nextCharactersJob(job)) : null;
  if (again) return again;
  const hasGaps = book.state === "in_review" && missingPictures(book).length > 0;
  return hasGaps ? { action: "missing_pictures", priceCode: null } : null;
}

const actionOf = (next: ReturnType<typeof nextBookJob>): Making["next"] =>
  next && next.action !== "new" ? { action: next.action, priceCode: next.priceCode } : null;
