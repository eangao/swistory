import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import type { PriceCode } from "@swistory/shared/db/prices";
import type { Db } from "@swistory/shared/db";
import { jobs } from "@swistory/shared/db/schema";
import { addAuthUser, createTestDb, type TestDb } from "@swistory/shared/db/testing";
import type { JobKind, JobState } from "@swistory/shared/db/values";
import { createMemoryStore, type FileStore } from "@swistory/shared/storage";
import type { Book, BookChoices, FileRef, StoryDraft } from "../contract";
import { honestyDraft, sampleBook, sampleDraft } from "../sample/book";
import {
  approveAll,
  bookFileKey,
  createBook,
  ensureAccount,
  getBook,
  saveNarration,
  saveStory,
  setBookState,
  setCharacterReference,
  setCoverArt,
  setFaithfulness,
  setPagePicture,
} from "../store";
import type { Credits, RunLook, Runs, StartDeps, TaskName } from "./deps";
import { readJob, type JobRow } from "./job";
import type { Progress } from "./progress";

// For tests only: a world with a database, an account, and fakes that write down what they were asked.

type CreditCall =
  | { type: "charge"; jobId: string; priceCode: PriceCode }
  | { type: "refund"; chargedJobId: string };
type FakeCredits = Credits & { calls: CreditCall[]; enough: boolean };
type FakeRuns = Runs & {
  /** Each pair of jobId and resumes once; the first is `run-1`. */
  started: { task: TaskName; jobId: string; resumes: number }[];
  cancelled: string[];
  /** A run that is not in here is alive. */
  looks: Map<string, RunLook>;
  down: boolean;
};

export type World = {
  test: TestDb;
  db: Db;
  files: FileStore;
  accountId: string;
  credits: FakeCredits;
  runs: FakeRuns;
  logs: unknown[];
  clock: { now: Date };
  deps: StartDeps;
};

function fakeCredits(): FakeCredits {
  const credits: FakeCredits = {
    calls: [],
    enough: true,
    async charge(_tx, { jobId, priceCode }) {
      credits.calls.push({ type: "charge", jobId, priceCode });
      return credits.enough ? "ok" : "not_enough_credits";
    },
    async refund(_tx, { chargedJobId }) {
      credits.calls.push({ type: "refund", chargedJobId });
    },
  };
  return credits;
}

function fakeRuns(): FakeRuns {
  const runs: FakeRuns = {
    started: [],
    cancelled: [],
    looks: new Map(),
    down: false,
    async start(input) {
      if (runs.down) throw new Error("The background runs cannot be reached");
      const same = runs.started.findIndex((run) => run.jobId === input.jobId && run.resumes === input.resumes);
      return `run-${same === -1 ? runs.started.push(input) : same + 1}`;
    },
    async cancel(runId) {
      if (runs.down) throw new Error("The background runs cannot be reached");
      runs.cancelled.push(runId);
    },
    async look(runId) {
      return runs.looks.get(runId) ?? { state: "alive" };
    },
  };
  return runs;
}

/**
 * Call it once at the top of a test file: one database for the file, and a new account, files, and
 * fakes for each test. It is filled before each test, so read its fields inside a test, never at the top.
 */
export function openWorld(): World {
  const world = {} as World;

  beforeAll(async () => {
    world.test = await createTestDb();
    world.db = world.test.db;
  });
  beforeEach(async () => {
    const { db } = world;
    const accountId = await addAuthUser(world.test.client);
    await ensureAccount(db, { id: accountId, email: "parent@example.com" });
    const credits = fakeCredits();
    const runs = fakeRuns();
    const logs: unknown[] = [];
    const clock = { now: new Date() };
    const log: StartDeps["log"] = (event, fields) => logs.push({ event, ...fields });
    const deps: StartDeps = { db, credits, runs, log, now: () => clock.now };
    Object.assign(world, { accountId, files: createMemoryStore(), credits, runs, logs, clock, deps });
  });
  afterAll(async () => {
    await world.test.close();
  });

  return world;
}

/** The voice a new account has. */
const VOICE_ID = accountSettingsSchema.parse({}).voiceId;

const { kind, idea, storyPlan, scriptureRef, value, ageBand, pageCount, styleId, translation } = sampleBook;
const bibleChoices: BookChoices = {
  kind,
  idea,
  storyPlan,
  scriptureRef,
  value,
  ageBand,
  pageCount,
  styleId,
  translation,
};

/** The character-building kind. */
export const honestyChoices: BookChoices = {
  ...bibleChoices,
  kind: "character",
  idea: "a girl who breaks a jar and tells the truth",
  storyPlan: "A plan about telling the truth.",
  scriptureRef: null,
  value: "honesty",
};

export const draftBook = (world: World, choices: Partial<BookChoices> = {}): Promise<Book> =>
  createBook(world.db, world.accountId, { ...bibleChoices, ...choices });

/** The sample's story for the book's kind, its pages said again until there are enough. */
function storyFor(book: Book): StoryDraft {
  const story = book.kind === "bible" ? sampleDraft : honestyDraft;
  const pages = Array.from({ length: book.pageCount }, (_, index) => story.pages[index % story.pages.length]!);
  return { ...story, pages };
}

/** A book with every part there. `making` is the moment before its job ends. */
export async function wholeBook(
  world: World,
  { state = "in_review", choices }: { state?: "making" | "in_review" | "approved"; choices?: Partial<BookChoices> } = {},
): Promise<Book> {
  const { db, files } = world;
  const { id } = await draftBook(world, choices);
  const read = async () => (await getBook(db, id))!;
  const put = async (name: string, mimeType: "image/png" | "audio/mpeg"): Promise<FileRef> => {
    const key = bookFileKey(id, name, mimeType);
    await files.put(key, new TextEncoder().encode(name), mimeType);
    return mimeType === "image/png" ? { key, mimeType, width: 4, height: 3 } : { key, mimeType, width: null, height: null };
  };

  await setBookState(db, id, "making");
  await saveStory(db, id, storyFor(await read()));
  const book = await read();
  if (book.kind === "bible") await setFaithfulness(db, id, [{ pageNumber: 2, note: "The hill is not in the passage." }]);
  for (const each of book.characters) {
    await setCharacterReference(db, each.id, await put(`character-${each.position}`, "image/png"));
  }
  await setCoverArt(db, id, await put("cover", "image/png"));
  for (const page of book.pages) {
    await setPagePicture(db, page.id, await put(`page-${page.pageNumber}`, "image/png"));
    const audio = await put(`page-${page.pageNumber}`, "audio/mpeg");
    await saveNarration(db, page.id, { voiceId: VOICE_ID, audio, durationMs: 1000, words: [], text: page.text });
  }
  if (state !== "making") await setBookState(db, id, "in_review");
  if (state === "approved") await approveAll(db, id, await read());
  return read();
}

/** Writes a job's row and nothing else: the book's state stays as it is. */
export async function addJob(
  { db }: World,
  book: Book,
  job: {
    kind: JobKind;
    state?: JobState;
    progress?: Partial<Progress>;
    runId?: string | null;
    pageId?: string | null;
    failureCode?: string;
  },
): Promise<JobRow> {
  const progress: Progress = {
    mode: "whole",
    parts: [],
    voiceId: VOICE_ID,
    picturesStarted: false,
    chargedJobId: null,
    resumes: 0,
    changes: [],
    ...job.progress,
  };
  const [row] = await db
    .insert(jobs)
    .values({ ...job, progress, bookId: book.id, accountId: book.ownerId })
    .returning({ id: jobs.id });
  return (await readJob(db, row!.id))!;
}
