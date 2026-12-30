import type { Db } from "@swistory/shared/db";
import type { Book, Character, JesusDepiction, NamedPicture, Page, PictureState } from "../contract";
import {
  saveCharacterLook,
  saveNarration,
  setCharacterReference,
  setCharacterReferenceState,
  setCoverArt,
  setCoverArtState,
  setPagePicture,
  setPictureState,
} from "../store";
import { isJesus } from "../styles";
import { callProvider, PartFailed, withTries, type Made, type PartContext } from "./call";
import { changeAsRun, JobEnded, readJob, type JobRow } from "./job";
import { drawPicture, keepFile, removeFiles } from "./make-picture";
import { makeCheck, makeStory, makeWords } from "./make-words";
import { ownerSettings } from "./owner-settings";
import type { Part, Progress } from "./progress";

// One part of a job: marked, made with no transaction open, and saved with its mark in one transaction.

const REFERENCE_SECONDS = 15 * 60;

/**
 * Makes one part and says how it went. What is not the part's own failure goes through to the
 * caller: a job that ended or is another run's, a run told to stop, and our own errors.
 */
export async function makePart(ctx: PartContext, part: Part): Promise<"done" | "failed" | "blocked"> {
  const { deps, run } = ctx;
  let made: Made;
  try {
    const { book, progress } = await begin(ctx, part);
    made = await work(ctx, part, book, progress);
  } catch (error) {
    if (error instanceof PartFailed) return markFailed(ctx, part, error);
    throw error;
  }

  let unused;
  try {
    unused = await changeAsRun(deps.db, run, async (tx, job, book) => {
      const left = await made.save(tx, job, book);
      partIn(job, part).state = "done";
      return left;
    });
  } catch (error) {
    if (error instanceof JobEnded || !(await mayBeSaved(ctx, part))) await removeFiles(deps, run.jobId, made.files);
    throw error;
  }
  await removeFiles(deps, run.jobId, unused);
  return "done";
}

/**
 * A connection can drop just as a save is committed, so an error does not prove that nothing was
 * saved. In doubt the file stays: one that no row names is harmless, but a ready picture whose file
 * is gone is broken, and nothing would make it again.
 */
async function mayBeSaved({ deps, run }: PartContext, part: Part): Promise<boolean> {
  try {
    const job = await readJob(deps.db, run.jobId);
    return job !== null && partIn(job, part).state === "done";
  } catch {
    return true;
  }
}

/** Two parts of a job are made side by side, so a part is found again in the job as it is now. */
function partIn(job: JobRow, { kind, number }: Part): Part {
  const part = job.progress.parts.find((each) => each.kind === kind && each.number === number);
  if (!part) throw new Error(`The job has no part ${kind} ${number}`);
  return part;
}

function pageIn(book: Book, { number }: Part): Page {
  const page = book.pages.find((each) => each.pageNumber === number);
  if (!page) throw new Error(`The book has no page ${number}`);
  return page;
}

function characterIn(book: Book, { number }: Part): Character {
  const character = book.characters.find((each) => each.position === number);
  if (!character) throw new Error(`The book has no character ${number}`);
  return character;
}

/** Marks the part, and answers the book and the progress as they are now. */
const begin = ({ deps, run }: PartContext, part: Part): Promise<{ book: Book; progress: Progress }> =>
  changeAsRun(deps.db, run, async (tx, job, book) => {
    const now = partIn(job, part);
    now.state = "making";
    now.code = null;
    // Under the job's lock, so a cancel lands clearly before the first picture or after it.
    if (part.kind === "character" || part.kind === "cover" || part.kind === "page") job.progress.picturesStarted = true;
    await markPicture(tx, book, part, "making");
    return { book, progress: job.progress };
  });

async function markFailed({ deps, run }: PartContext, part: Part, { state, code }: PartFailed) {
  await changeAsRun(deps.db, run, async (tx, job, book) => {
    Object.assign(partIn(job, part), { state, code });
    await markPicture(tx, book, part, state);
  });
  deps.log("part_failed", { jobId: run.jobId, part: part.kind, number: part.number, code });
  return state;
}

/** A picture that is ready stays so, with its approval, until a new one is saved. */
async function markPicture(tx: Db, book: Book, part: Part, state: Exclude<PictureState, "ready">) {
  if (part.kind === "character") {
    const { id, referenceState } = characterIn(book, part);
    if (referenceState !== "ready") await setCharacterReferenceState(tx, id, state);
  } else if (part.kind === "cover") {
    if (book.cover.artState !== "ready") await setCoverArtState(tx, book.id, state);
  } else if (part.kind === "page") {
    const { id, pictureState } = pageIn(book, part);
    if (pictureState !== "ready") await setPictureState(tx, id, state);
  }
}

function work(ctx: PartContext, part: Part, book: Book, progress: Progress): Promise<Made> {
  switch (part.kind) {
    case "story":
      return makeStory(ctx, book);
    case "check":
      return makeCheck(ctx, book);
    case "words":
      return makeWords(ctx, book, pageIn(book, part));
    case "character":
      return makeCharacter(ctx, book, characterIn(book, part), progress);
    case "cover":
      return makeCover(ctx, book);
    case "page":
      return makePagePicture(ctx, book, pageIn(book, part));
    case "voice":
      return makeVoice(ctx, book, pageIn(book, part), progress.voiceId);
  }
}

/** How the family has Jesus shown, as it is now. None chosen is with a kind face. */
const jesusNow = async (ctx: PartContext, book: Book): Promise<JesusDepiction> =>
  (await ownerSettings(ctx, book)).jesusDepiction ?? "face";

async function makeCharacter(ctx: PartContext, book: Book, character: Character, { changes }: Progress): Promise<Made> {
  const { id, position } = character;
  const change = changes.find((each) => each.position === position);
  const { name, description } = change ?? character;
  const { styleId, kind } = book;
  const reference = await drawPicture(ctx, `character-${position}`, () =>
    withTries(ctx, "picture.characterReference", async () => {
      const jesus = await jesusNow(ctx, book);
      return callProvider(ctx, "picture", "characterReference", { character: { name, description }, styleId, kind, jesus });
    }),
  );
  return {
    files: [reference],
    save: (tx) =>
      change ? saveCharacterLook(tx, id, { name, description, reference }) : setCharacterReference(tx, id, reference),
  };
}

/**
 * Every character's picture, as the contract has no list of who is on a page. Signed anew for each
 * call, never stored. Where Jesus is not drawn his is left out: it may be from before that choice.
 */
async function signReferences({ deps }: PartContext, book: Book, jesus: JesusDepiction): Promise<NamedPicture[]> {
  const drawn = book.characters.filter(({ name }) => jesus !== "not-drawn" || !isJesus(book.kind, name));
  const signed = drawn.map(async ({ name, description, reference }) => {
    if (!reference) return [];
    const url = await deps.files.urlFor(reference.key, { expiresInSeconds: REFERENCE_SECONDS });
    return [{ url, mimeType: reference.mimeType, name, description }];
  });
  return (await Promise.all(signed)).flat();
}

/** What a page's picture and the cover's are both told, as it is at this try. */
async function sceneInput(ctx: PartContext, book: Book, scene: string) {
  const { styleId, ageBand, kind } = book;
  const jesus = await jesusNow(ctx, book);
  return { scene, styleId, ageBand, kind, jesus, references: await signReferences(ctx, book, jesus) };
}

async function makeCover(ctx: PartContext, book: Book): Promise<Made> {
  const { illustrationPrompt, titlePosition } = book.cover;
  const art = await drawPicture(ctx, "cover", () =>
    withTries(ctx, "picture.coverArt", async () =>
      callProvider(ctx, "picture", "coverArt", { ...(await sceneInput(ctx, book, illustrationPrompt)), titlePosition }),
    ),
  );
  return { files: [art], save: (tx) => setCoverArt(tx, book.id, art) };
}

async function makePagePicture(ctx: PartContext, book: Book, page: Page): Promise<Made> {
  const picture = await drawPicture(ctx, `page-${page.pageNumber}`, () =>
    withTries(ctx, "picture.pagePicture", async () =>
      callProvider(ctx, "picture", "pagePicture", await sceneInput(ctx, book, page.illustrationPrompt)),
    ),
  );
  return { files: [picture], save: (tx) => setPagePicture(tx, page.id, picture) };
}

async function makeVoice(ctx: PartContext, book: Book, page: Page, voiceId: string): Promise<Made> {
  const { text, pageNumber } = page;
  const { audio: made, durationMs, words } = await withTries(ctx, "voice.narrate", () =>
    callProvider(ctx, "voice", "narrate", { text, voiceId, language: book.language }),
  );
  const audio = await keepFile(ctx, `page-${pageNumber}`, made, "audio");
  // With the words that were sent: if the page has changed since, the store knows it is stale.
  return { files: [audio], save: (tx) => saveNarration(tx, page.id, { voiceId, audio, durationMs, words, text }) };
}
