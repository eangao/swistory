import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import type { PriceCode } from "@swistory/shared/db/prices";
import type { Db } from "@swistory/shared/db";
import { accounts, jobs } from "@swistory/shared/db/schema";
import type { JobKind } from "@swistory/shared/db/values";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { characterSchema, type Book, type Page } from "../contract";
import { lockBook, setBookState } from "../store";
import type { StartDeps } from "./deps";
import { endJobIn } from "./end";
import { bookJobs, isOpen, type JobRow } from "./job";
import { launchJob } from "./launch";
import {
  isMissing,
  isPictureFree,
  missingPictures,
  nextBookJob,
  nextCharactersJob,
  overlaps,
  touchOf,
  type NextJob,
  type Touch,
} from "./parts";
import { newPart, type Part, type Progress } from "./progress";

// Every way a job starts. A refusal is an answer, not a throw, and leaves nothing behind.

export type Refusal =
  | "not_found"
  | "busy"
  | "wrong_state"
  | "nothing_to_do"
  | "not_switched_on"
  | "not_enough_credits";
export type Started = { ok: true; jobId: string } | { ok: false; reason: Refusal };
export type Asked = { accountId: string; bookId: string };

type Plan = Omit<NextJob, "action"> & { kind: JobKind; pageId: string | null; mode: Progress["mode"] };
/** Pure. `past` is every job of the book, the newest first. */
type Planner = (book: Book, past: JobRow[], voiceId: string) => Plan | Refusal;

const refuse = (reason: Refusal): Started => ({ ok: false, reason });

/** Thrown inside the start's transaction to undo it all. */
class NotEnoughCredits extends Error {}

/** `touches` is asked before `plan`: a book that is being worked on is busy, whatever else is true of it. */
async function startJob(
  deps: StartDeps,
  asked: Asked,
  touches: (book: Book) => Touch,
  plan: Planner,
): Promise<Started> {
  if (!deps.runs) return refuse("not_switched_on");
  try {
    const started = await deps.db.transaction((tx) => writeJob(tx, deps, asked, touches, plan));
    if (started.ok && started.launch) await launchJob(deps, started.jobId);
    return started.ok ? { ok: true, jobId: started.jobId } : started;
  } catch (error) {
    if (error instanceof NotEnoughCredits) return refuse("not_enough_credits");
    throw error;
  }
}

async function writeJob(
  tx: Db,
  deps: StartDeps,
  { accountId, bookId }: Asked,
  touches: (book: Book) => Touch,
  planner: Planner,
): Promise<{ ok: true; jobId: string; launch: boolean } | { ok: false; reason: Refusal }> {
  // Never "update", here or in an ending: a run that holds its book may still ask for a key share of
  // the account, for a foreign key, and would wait for this lock while this waits for the book. "No
  // key update" lets that through, and starts, endings, and credit changes still wait for each other.
  const [account] = await tx.select().from(accounts).where(eq(accounts.id, accountId)).for("no key update");
  const book = account ? await lockBook(tx, bookId, { ownerId: accountId }) : null;
  if (!account || !book) return { ok: false, reason: "not_found" };

  const past = await bookJobs(tx, bookId);
  const touch = touches(book);
  if (past.some((job) => isOpen(job.state) && overlaps(touchOf(job), touch))) return { ok: false, reason: "busy" };

  const { voiceId } = accountSettingsSchema.parse(account.settings);
  const plan = planner(book, past, voiceId);
  if (typeof plan === "string") return { ok: false, reason: plan };

  const { kind, pageId, priceCode, mode, parts, changes, picturesStarted } = plan;
  const id = randomUUID();
  const chargedJobId = priceCode ? id : plan.chargedJobId;
  const progress: Progress = { mode, parts, voiceId, picturesStarted, chargedJobId, resumes: 0, changes };
  // Always after the job before it, so that "the last job" is never a tie.
  const createdAt = new Date(Math.max(deps.now().getTime(), (past[0]?.createdAt.getTime() ?? 0) + 1));
  const [row] = await tx.insert(jobs).values({ id, accountId, bookId, pageId, kind, progress, createdAt }).returning();

  if (priceCode && (await deps.credits.charge(tx, { accountId, bookId, jobId: id, priceCode })) !== "ok") {
    throw new NotEnoughCredits();
  }
  if (kind === "book" && mode === "whole") await setBookState(tx, bookId, "making");

  // The job before it ended after its last part was saved: there is nothing for a run to do.
  const launch = parts.some((part) => part.state !== "done");
  if (!launch) await endJobIn(tx, deps, { ...row!, progress }, { state: "done" });
  return { ok: true, jobId: id, launch };
}

const everything = (): Touch => "everything";
const onlyPage = (pageNumber: number) => (): Touch => ({ cover: false, pages: [pageNumber] });

const isMade = (book: Book) => book.state === "in_review" || book.state === "approved";

/** A job that is neither a carry on nor one for a single page, unless `more` says so. */
const planOf = (kind: JobKind, parts: Part[], priceCode: PriceCode | null, more: Partial<Plan> = {}): Plan => ({
  kind,
  parts,
  priceCode,
  pageId: null,
  mode: "whole",
  chargedJobId: null,
  picturesStarted: false,
  changes: [],
  ...more,
});

/** Create, Try again, or Carry on: which one it is, is worked out. */
export const startBook = (deps: StartDeps, asked: Asked): Promise<Started> =>
  startJob(deps, asked, everything, (book, past, voiceId) => {
    const last = past.find((job) => job.kind === "book" && job.progress.mode === "whole") ?? null;
    const next = nextBookJob(book, last, voiceId);
    return next ? planOf("book", next.parts, next.priceCode, next) : "wrong_state";
  });

/** Every picture that could not be made, in one free job. */
export const startMissingPictures = (deps: StartDeps, asked: Asked): Promise<Started> => {
  const touches = (book: Book): Touch => {
    const parts = missingPictures(book);
    return {
      cover: parts.some((part) => part.kind === "cover"),
      pages: parts.flatMap((part) => (part.number === null ? [] : [part.number])),
    };
  };
  return startJob(deps, asked, touches, (book) => {
    if (book.state !== "in_review") return "wrong_state";
    const parts = missingPictures(book);
    return parts.length > 0 ? planOf("book", parts, null, { mode: "missing_pictures" }) : "nothing_to_do";
  });
};

type OnPage = Asked & { pageNumber: number };

const startOnPage = (
  deps: StartDeps,
  { pageNumber, ...asked }: OnPage,
  plan: (page: Page, ...rest: Parameters<Planner>) => Plan | Refusal,
): Promise<Started> =>
  startJob(deps, asked, onlyPage(pageNumber), (book, past, voiceId) => {
    if (!isMade(book)) return "wrong_state";
    const page = book.pages.find((each) => each.pageNumber === pageNumber);
    return page ? plan(page, book, past, voiceId) : "not_found";
  });

export const startPagePicture = (deps: StartDeps, asked: OnPage): Promise<Started> =>
  startOnPage(deps, asked, ({ id: pageId, pageNumber }, book, past) => {
    const priceCode = isPictureFree(book, pageNumber, past) ? null : "cost:new_picture";
    return planOf("page_picture", [newPart("page", pageNumber)], priceCode, { pageId });
  });

export const startCover = (deps: StartDeps, asked: Asked): Promise<Started> =>
  startJob(deps, asked, () => ({ cover: true, pages: [] }), (book, past) => {
    if (!isMade(book)) return "wrong_state";
    return planOf("cover", [newPart("cover")], isPictureFree(book, "cover", past) ? null : "cost:new_cover");
  });

export const startPageWords = (deps: StartDeps, asked: OnPage): Promise<Started> =>
  startOnPage(deps, asked, ({ id: pageId, pageNumber }) =>
    planOf("page_words", [newPart("words", pageNumber), newPart("voice", pageNumber)], "cost:rewrite", { pageId }),
  );

/** One page's voice, or with no page number every voice that is missing or stale. Always free. */
export const startNarration = (
  deps: StartDeps,
  { pageNumber, ...asked }: Asked & { pageNumber?: number },
): Promise<Started> => {
  const read = (pages: Page[], voiceId: string, pageId: string | null): Plan | Refusal => {
    const parts = pages.filter((page) => isMissing.narration(page, voiceId)).map((p) => newPart("voice", p.pageNumber));
    return parts.length > 0 ? planOf("narration", parts, null, { pageId }) : "nothing_to_do";
  };
  if (pageNumber !== undefined) {
    return startOnPage(deps, { ...asked, pageNumber }, (page, _book, _past, voiceId) => read([page], voiceId, page.id));
  }
  return startJob(deps, asked, () => ({ cover: false, pages: "all" }), (book, _past, voiceId) =>
    isMade(book) ? read(book.pages, voiceId, null) : "wrong_state",
  );
};

/** Throws on a name or a look the contract does not take: a form checks them first. */
export const startCharacters = (
  deps: StartDeps,
  { changes: given, ...asked }: Asked & { changes: { characterId: string; name: string; description: string }[] },
): Promise<Started> =>
  startJob(deps, asked, everything, (book) => {
    if (!isMade(book)) return "wrong_state";
    if (given.some((change) => !book.characters.some(({ id }) => id === change.characterId))) return "not_found";

    const { name, description } = characterSchema.shape;
    const changes = book.characters.flatMap((character) => {
      const change = given.find(({ characterId }) => characterId === character.id);
      if (!change) return [];
      const look = { name: name.parse(change.name), description: description.parse(change.description) };
      const same = look.name === character.name && look.description === character.description;
      return same ? [] : [{ position: character.position, ...look }];
    });
    if (changes.length === 0) return "nothing_to_do";
    const parts = [
      ...changes.map(({ position }) => newPart("character", position)),
      newPart("cover"),
      ...book.pages.map((page) => newPart("page", page.pageNumber)),
    ];
    return planOf("characters", parts, "cost:characters", { changes });
  });

/** Carry on or Try again for the last `characters` job, with the names and looks it was given. */
export const continueCharacters = (deps: StartDeps, asked: Asked): Promise<Started> =>
  startJob(deps, asked, everything, (book, past) => {
    if (!isMade(book)) return "wrong_state";
    const next = nextCharactersJob(past.find((job) => job.kind === "characters") ?? null);
    return next ? planOf("characters", next.parts, next.priceCode, next) : "nothing_to_do";
  });
