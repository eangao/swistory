import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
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
import type { PartContext } from "./call";
import type { RunDeps, StartDeps } from "./deps";
import { claimJob, openStage, readJob, type JobRow } from "./job";
import { phaseOf } from "./parts";
import type { Progress } from "./progress";
import { fakeCredits, fakeRunDeps, fakeRuns, type FakeCredits, type FakeRuns, type Overrides } from "./testing-fakes";

// For tests only: a world with a database, an account, and fakes that write down what they were asked.

export type World = {
  test: TestDb;
  db: Db;
  files: FileStore;
  accountId: string;
  credits: FakeCredits;
  runs: FakeRuns;
  logs: unknown[];
  clock: { now: Date };
  /** How long each wait between two tries was to be. */
  waits: number[];
  deps: StartDeps;
  runDeps(overrides?: Overrides): RunDeps;
};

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
    const files = createMemoryStore();
    const waits: number[] = [];
    const runDeps = (overrides?: Overrides) => fakeRunDeps(deps, files, waits, overrides);
    Object.assign(world, { accountId, files, credits, runs, logs, clock, waits, deps, runDeps } satisfies Partial<World>);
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

/** A book being made, with its story and nothing after it. */
export async function writtenBook(world: World, choices?: Partial<BookChoices>): Promise<Book> {
  const { db } = world;
  const book = await draftBook(world, choices);
  await setBookState(db, book.id, "making");
  await saveStory(db, book.id, storyFor(book));
  return (await getBook(db, book.id))!;
}

/** A book with every part there. `making` is the moment before its job ends. */
export async function wholeBook(
  world: World,
  { state = "in_review", choices }: { state?: "making" | "in_review" | "approved"; choices?: Partial<BookChoices> } = {},
): Promise<Book> {
  const { db, files } = world;
  const book = await writtenBook(world, choices);
  const { id } = book;
  const read = async () => (await getBook(db, id))!;
  const put = async (name: string, mimeType: "image/png" | "audio/mpeg"): Promise<FileRef> => {
    const key = bookFileKey(id, name, mimeType);
    await files.put(key, new TextEncoder().encode(name), mimeType);
    return mimeType === "image/png" ? { key, mimeType, width: 4, height: 3 } : { key, mimeType, width: null, height: null };
  };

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

type NewJob = {
  kind: JobKind;
  state?: JobState;
  progress?: Partial<Progress>;
  runId?: string | null;
  pageId?: string | null;
  failureCode?: string;
};

/** Writes a job's row and nothing else: the book's state stays as it is. */
export async function addJob({ db }: World, book: Book, job: NewJob): Promise<JobRow> {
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

/** A job that a run has claimed, with the stage of its first part open: what the making of a part is given. */
export async function startedRun(world: World, book: Book, job: NewJob, runId = "run-1"): Promise<PartContext> {
  const deps = world.runDeps();
  const { id, progress } = await addJob(world, book, job);
  const run = { jobId: id, runId, resumes: progress.resumes };
  const claimed = (await claimJob(deps, run))!;
  const [first] = progress.parts;
  return { deps, run, job: claimed, stageId: await openStage(world.db, run, first ? phaseOf(first) : "story") };
}
