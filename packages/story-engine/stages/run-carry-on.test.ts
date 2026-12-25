import type { Book } from "../contract";
import { getBook } from "../store";
import { cancelMaking } from "./cancel";
import { startBook } from "./start";
import { draftBook, filesOf, jobIdOf, openWorld, rowsOf, runIt } from "./testing";
import { fakeProviders } from "./testing-fakes";

// Makes several whole books, which runs past the default five seconds on a busy computer.
const WHOLE_BOOKS = { timeout: 30_000 };

// A book job that was cancelled or failed, and the job that follows it.

const world = openWorld();
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });
const start = (book: Book) => jobIdOf(startBook(world.deps, asked(book)));

const partsOf = async (jobId: string, state: string) =>
  (await rowsOf(world, jobId)).job.progress.parts
    .filter((part) => part.state === state)
    .map(({ kind, number }) => (number ? `${kind} ${number}` : kind));

async function expectFinished(book: Book, jobId: string) {
  const after = await read(book);
  expect(after.state).toBe("in_review");
  expect(after.pages.every((page) => page.pictureState === "ready" && page.narrations.length === 1)).toBe(true);
  expect(world.stored()).toEqual(filesOf(after));
  expect((await rowsOf(world, jobId)).job.state).toBe("done");
}

describe("a cancel", () => {
  /** Cancels while a part's call is out. */
  async function cancelAt(book: Book, name: string) {
    const jobId = await start(book);
    let answer: Awaited<ReturnType<typeof cancelMaking>> | null = null;
    const providers = fakeProviders({}, async (part) => {
      if (part === name) answer ??= await cancelMaking(world.deps, asked(book));
    });
    expect(await runIt(world, jobId, providers)).toEqual({ result: "stopped" });
    expect(answer).toEqual({ ok: true, creditsBack: false });
    expect(world.stored()).toEqual(filesOf(await read(book)));
    return { jobId, providers };
  }

  it("while a page is drawn is followed by a carry on that makes nothing again", WHOLE_BOOKS, async () => {
    const book = await draftBook(world);
    const { jobId, providers } = await cancelAt(book, "page 4");
    expect((await read(book)).state).toBe("failed");
    const done = await partsOf(jobId, "done");
    // The fourth page was begun once one of the first three was done.
    expect(done).toEqual(expect.arrayContaining(["cover", expect.stringMatching(/^page [123]$/)]));

    const next = await start(book);
    expect(await runIt(world, next, providers)).toEqual({ result: "done" });
    for (const part of done) expect(providers.asked()[part], part).toBe(1);
    await expectFinished(book, next);
    expect(world.credits.calls).toEqual([{ type: "charge", jobId, priceCode: "cost:book:6" }]);
  });

  it("whose carry on then fails gives back what the first job was charged, once", async () => {
    const book = await draftBook(world);
    const { jobId } = await cancelAt(book, "character 2");
    const next = await start(book);
    expect(await runIt(world, next, fakeProviders({ character: "provider_refused" }))).toEqual({ result: "failed" });
    expect(await runIt(world, next)).toEqual({ result: "stopped" });
    expect(world.credits.calls.filter((call) => call.type === "refund")).toEqual([
      { type: "refund", chargedJobId: jobId },
    ]);
  });
});

describe("trying again", () => {
  it("after a blocked character writes a new story, and the old one's files go", async () => {
    const book = await draftBook(world);
    const providers = fakeProviders({ "character 2": "unsafe" });
    expect(await runIt(world, await start(book), providers)).toEqual({ result: "failed" });
    const old = await read(book);
    expect(world.stored()).toHaveLength(1);

    delete providers.fails["character 2"];
    const next = await start(book);
    expect(await runIt(world, next, providers)).toEqual({ result: "done" });
    expect(providers.asked()).toMatchObject({ story: 2, check: 2, "character 1": 2 });
    const oldIds = old.characters.map((character) => character.id);
    expect((await read(book)).characters.filter((character) => oldIds.includes(character.id))).toEqual([]);
    expect(world.stored()).not.toContain(old.characters[0]!.reference!.key);
    await expectFinished(book, next);
  });

  it("after an outage keeps the story", async () => {
    const book = await draftBook(world);
    const providers = fakeProviders({ character: "provider_unavailable" });
    expect(await runIt(world, await start(book), providers)).toEqual({ result: "failed" });
    delete providers.fails.character;
    const next = await start(book);
    expect(await runIt(world, next, providers)).toEqual({ result: "done" });
    expect(providers.asked()).toMatchObject({ story: 1, check: 1 });
    await expectFinished(book, next);
  });
});
