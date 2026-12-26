import { randomUUID } from "node:crypto";
import { jobs } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { Book } from "../contract";
import { approveAll, getBook, setCoverArtState, setPagePicture, setPageWords, setPictureState } from "../store";
import { endJob } from "./end";
import { bookJobs, readJob } from "./job";
import { newPart, type Part } from "./progress";
import {
  continueCharacters,
  startBook,
  startCharacters,
  startCover,
  startMissingPictures,
  startNarration,
  startPagePicture,
  startPageWords,
  type Started,
} from "./start";
import { addJob, draftBook, openWorld, wholeBook } from "./testing";

const world = openWorld();
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });
const onPage = (book: Book, pageNumber: number) => ({ ...asked(book), pageNumber });
const refused = (reason: string) => ({ ok: false, reason });
const names = (parts: Part[]) => parts.map((part) => (part.number === null ? part.kind : `${part.kind}:${part.number}`));
const prices = () => world.credits.calls.map((call) => call.type === "charge" && call.priceCode);

async function jobOf(started: Started) {
  if (!started.ok) throw new Error(`Refused: ${started.reason}`);
  return (await readJob(world.db, started.jobId))!;
}
/** Ends the job as its run would, with every part made. */
async function finish(jobId: string) {
  const { progress } = (await readJob(world.db, jobId))!;
  for (const part of progress.parts) part.state = "done";
  await world.db.update(jobs).set({ progress }).where(eq(jobs.id, jobId));
  await endJob(world.deps, jobId, { state: "done" });
}
const change = (book: Book, look: Partial<{ name: string; description: string }> = {}) => {
  const { id: characterId, name, description } = book.characters[0]!;
  return { characterId, name, description, ...look };
};

describe("one part", () => {
  it("knows its page, its parts, its price, and its task", async () => {
    const book = await wholeBook(world, { state: "approved" });
    const picture = await jobOf(await startPagePicture(world.deps, onPage(book, 2)));
    const words = await jobOf(await startPageWords(world.deps, onPage(book, 3)));
    const cover = await jobOf(await startCover(world.deps, asked(book)));
    expect(picture).toMatchObject({ kind: "page_picture", pageId: book.pages[1]!.id });
    expect(words).toMatchObject({ kind: "page_words", pageId: book.pages[2]!.id });
    expect(cover).toMatchObject({ kind: "cover", pageId: null });
    expect([picture, words, cover].map((job) => names(job.progress.parts))).toEqual([
      ["page:2"],
      ["words:3", "voice:3"],
      ["cover"],
    ]);
    for (const job of [picture, words, cover]) expect(job.progress.chargedJobId).toBe(job.id);
    expect(prices()).toEqual(["cost:new_picture", "cost:rewrite", "cost:new_cover"]);
    expect(world.runs.started.map((run) => run.task)).toEqual(["make-part", "make-part", "make-part"]);
    expect((await getBook(world.db, book.id))!.state).toBe("approved");
  });

  it("is refused before the book is made, and on a page the book does not have", async () => {
    const draft = await draftBook(world);
    const book = await wholeBook(world);
    for (const start of [startPagePicture, startPageWords, startNarration]) {
      expect(await start(world.deps, onPage(draft, 1))).toEqual(refused("wrong_state"));
      expect(await start(world.deps, onPage(book, 99))).toEqual(refused("not_found"));
    }
    expect(await startCover(world.deps, asked(draft))).toEqual(refused("wrong_state"));
    expect(await startNarration(world.deps, asked(draft))).toEqual(refused("wrong_state"));
  });

  it("without enough credits leaves nothing behind", async () => {
    world.credits.enough = false;
    const book = await wholeBook(world);
    expect(await startCover(world.deps, asked(book))).toEqual(refused("not_enough_credits"));
    expect(await bookJobs(world.db, book.id)).toEqual([]);
  });
});

describe("narration", () => {
  it("is free and reads only the pages with no voice for their words", async () => {
    const book = await wholeBook(world);
    expect(await startNarration(world.deps, asked(book))).toEqual(refused("nothing_to_do"));
    expect(await startNarration(world.deps, onPage(book, 2))).toEqual(refused("nothing_to_do"));

    for (const page of book.pages.slice(1, 3)) await setPageWords(world.db, page.id, "The sheep went home.");
    const one = await jobOf(await startNarration(world.deps, onPage(book, 2)));
    expect(one).toMatchObject({ pageId: book.pages[1]!.id, progress: { parts: [newPart("voice", 2)] } });
    // One page holds only that page.
    expect(await startPagePicture(world.deps, onPage(book, 5))).toMatchObject({ ok: true });
    await world.db.update(jobs).set({ state: "failed" }).where(eq(jobs.bookId, book.id));

    const all = await jobOf(await startNarration(world.deps, asked(book)));
    expect(all).toMatchObject({ kind: "narration", pageId: null, progress: { chargedJobId: null } });
    expect(names(all.progress.parts)).toEqual(["voice:2", "voice:3"]);
    expect(prices()).toEqual(["cost:new_picture"]);
  });
});

describe("what is busy", () => {
  it("is only the same page or cover", async () => {
    const book = await wholeBook(world);
    await setPageWords(world.db, book.pages[3]!.id, "The sheep went home.");
    await jobOf(await startCover(world.deps, asked(book)));
    const reading = await jobOf(await startNarration(world.deps, asked(book)));
    expect(await startPagePicture(world.deps, onPage(book, 2))).toEqual(refused("busy"));
    await finish(reading.id);

    await jobOf(await startPagePicture(world.deps, onPage(book, 2)));
    await jobOf(await startPagePicture(world.deps, onPage(book, 3)));
    expect(await startPagePicture(world.deps, onPage(book, 2))).toEqual(refused("busy"));
    expect(await startPageWords(world.deps, onPage(book, 2))).toEqual(refused("busy"));
    expect(await startNarration(world.deps, asked(book))).toEqual(refused("busy"));
    expect(await startCover(world.deps, asked(book))).toEqual(refused("busy"));
    expect(await startCharacters(world.deps, { ...asked(book), changes: [change(book, { name: "Asa" })] })).toEqual(
      refused("busy"),
    );
  });

  it("is everything while a whole book is made, whatever the book's state", async () => {
    const book = await draftBook(world);
    await jobOf(await startBook(world.deps, asked(book)));
    expect(await startBook(world.deps, asked(book))).toEqual(refused("busy"));
    expect(await startPagePicture(world.deps, onPage(book, 1))).toEqual(refused("busy"));
    expect(await startMissingPictures(world.deps, asked(book))).toEqual(refused("busy"));
    expect(await continueCharacters(world.deps, asked(book))).toEqual(refused("busy"));
  });

  it("is only the missing pages while missing pictures are made", async () => {
    const book = await wholeBook(world);
    await setPictureState(world.db, book.pages[1]!.id, "failed");
    await jobOf(await startMissingPictures(world.deps, asked(book)));
    expect(await startPagePicture(world.deps, onPage(book, 2))).toEqual(refused("busy"));
    expect(await startPagePicture(world.deps, onPage(book, 3))).toMatchObject({ ok: true });
  });
});

describe("a free picture", () => {
  it("is one that is not there", async () => {
    const book = await wholeBook(world);
    await setPictureState(world.db, book.pages[1]!.id, "blocked");
    await setCoverArtState(world.db, book.id, "failed");
    const page = await jobOf(await startPagePicture(world.deps, onPage(book, 2)));
    const cover = await jobOf(await startCover(world.deps, asked(book)));
    expect([page, cover].map((job) => job.progress.chargedJobId)).toEqual([null, null]);
    expect(world.credits.calls).toEqual([]);
  });

  it("is one the last finished characters job left undrawn, until it is drawn", async () => {
    const book = await wholeBook(world);
    const parts: Part[] = [{ ...newPart("page", 2), state: "failed", code: "provider_down" }];
    await addJob(world, book, { kind: "characters", state: "done", progress: { parts } });

    const free = await jobOf(await startPagePicture(world.deps, onPage(book, 2)));
    expect(free.progress.chargedJobId).toBeNull();
    await setPagePicture(world.db, book.pages[1]!.id, book.pages[1]!.picture!);
    await finish(free.id);

    const paid = await jobOf(await startPagePicture(world.deps, onPage(book, 2)));
    expect(paid.progress.chargedJobId).toBe(paid.id);
    expect(prices()).toEqual(["cost:new_picture"]);
  });
});

describe("new looks", () => {
  it("draw the changed characters, the cover, and every page, and wait in the job", async () => {
    const book = await wholeBook(world);
    await approveAll(world.db, book.id, book);
    const changes = [change(book, { description: "A tall man in a red coat." })];
    const job = await jobOf(await startCharacters(world.deps, { ...asked(book), changes }));
    const { position, name } = book.characters[0]!;
    expect(names(job.progress.parts)).toEqual([
      `character:${position}`,
      "cover",
      ...book.pages.map((page) => `page:${page.pageNumber}`),
    ]);
    expect(job.progress.changes).toEqual([{ position, name, description: "A tall man in a red coat." }]);
    expect(job.progress.chargedJobId).toBe(job.id);
    expect(prices()).toEqual(["cost:characters"]);
    expect(world.runs.started).toMatchObject([{ task: "make-book" }]);
    expect((await getBook(world.db, book.id))!).toMatchObject({ state: "approved", characters: book.characters });
  });

  it("are refused when they change nothing, name no character of the book, or are empty", async () => {
    const book = await wholeBook(world);
    const start = (changes: ReturnType<typeof change>[]) => startCharacters(world.deps, { ...asked(book), changes });
    expect(await start([])).toEqual(refused("nothing_to_do"));
    expect(await start([change(book)])).toEqual(refused("nothing_to_do"));
    const strangers = [change(book, { name: "Asa" }), { ...change(book), characterId: randomUUID() }];
    expect(await start(strangers)).toEqual(refused("not_found"));
    await expect(start([change(book, { name: " " })])).rejects.toThrow();
    expect(await bookJobs(world.db, book.id)).toEqual([]);
  });

  const parts: Part[] = [{ ...newPart("character", 1), state: "done" }, newPart("cover"), newPart("page", 1)];
  const changes = [{ position: 1, name: "Asa", description: "A tall man." }];

  it("are carried on for free after a cancel once pictures started", async () => {
    const book = await wholeBook(world);
    const chargedJobId = randomUUID();
    const progress = { parts, changes, chargedJobId, picturesStarted: true };
    await addJob(world, book, { kind: "characters", state: "cancelled", progress });
    const job = await jobOf(await continueCharacters(world.deps, asked(book)));
    expect(job).toMatchObject({ kind: "characters", progress });
    expect(world.credits.calls).toEqual([]);
  });

  it("are finished at once when the cancel came after the last picture", async () => {
    const book = await wholeBook(world);
    const progress = { parts: parts.slice(0, 1), changes, chargedJobId: randomUUID(), picturesStarted: true };
    await addJob(world, book, { kind: "characters", state: "cancelled", progress });
    expect(await jobOf(await continueCharacters(world.deps, asked(book)))).toMatchObject({ state: "done" });
    expect(world.runs.started).toEqual([]);
  });

  it("are tried again from the start, and charged, after a failure", async () => {
    const book = await wholeBook(world);
    await addJob(world, book, { kind: "characters", state: "failed", progress: { parts, changes } });
    const job = await jobOf(await continueCharacters(world.deps, asked(book)));
    expect(job.progress).toMatchObject({ changes, chargedJobId: job.id, picturesStarted: false });
    expect(job.progress.parts.every((part) => part.state === "waiting")).toBe(true);
    expect(prices()).toEqual(["cost:characters"]);
  });

  it("have nothing to continue when there was no such job or it is done", async () => {
    const book = await wholeBook(world);
    expect(await continueCharacters(world.deps, asked(book))).toEqual(refused("nothing_to_do"));
    await addJob(world, book, { kind: "characters", state: "done", progress: { parts } });
    expect(await continueCharacters(world.deps, asked(book))).toEqual(refused("nothing_to_do"));
    expect(await continueCharacters(world.deps, asked(await draftBook(world)))).toEqual(refused("wrong_state"));
  });
});
