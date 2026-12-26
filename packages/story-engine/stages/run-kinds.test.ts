import type { Book } from "../contract";
import { getBook, setPageWords } from "../store";
import { startCharacters, startCover, startNarration, startPagePicture, startPageWords } from "./start";
import { filesOf, jobIdOf, openWorld, rowsOf, runIt, wholeBook } from "./testing";
import { fakeProviders, type FakeProviders } from "./testing-fakes";

// The jobs on a book that is already made.

const world = openWorld();
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });

async function run(book: Book, started: Parameters<typeof jobIdOf>[0], fails: FakeProviders["fails"] = {}) {
  const jobId = await jobIdOf(started);
  const providers = fakeProviders(fails);
  const { result } = await runIt(world, jobId, providers);
  const after = await read(book);
  expect(world.stored()).toEqual(filesOf(after));
  const refunds = world.credits.calls.filter((call) => call.type === "refund");
  return { result, book: after, asked: providers.asked(), refunds, ...(await rowsOf(world, jobId)) };
}

describe("a characters job", () => {
  const LOOK = { name: "The old shepherd", description: "A tall man with a grey beard and a blue coat." };
  const redraw = (book: Book, fails?: FakeProviders["fails"]) =>
    run(book, startCharacters(world.deps, { ...asked(book), changes: [{ characterId: book.characters[0]!.id, ...LOOK }] }), fails);

  it("draws the changed character, the cover, and every page, and reopens the book", async () => {
    const old = await wholeBook(world, { state: "approved" });
    const { result, book, asked, stages } = await redraw(old);
    expect(result).toBe("done");
    expect(asked).toEqual({
      "character 1": 1,
      cover: 1,
      ...Object.fromEntries(old.pages.map((page) => [`page ${page.pageNumber}`, 1])),
    });
    expect(book.characters[0]).toMatchObject(LOOK);
    expect(book.characters[1]).toEqual(old.characters[1]);
    expect(book.state).toBe("in_review");
    expect(filesOf(book).filter((key) => filesOf(old).includes(key))).toHaveLength(1 + old.pages.length);
    expect(stages.map((stage) => stage.kind)).toEqual(["characters", "cover", "pictures"]);
  });

  it("leaves the old picture, and its approval, where a new one failed", async () => {
    const old = await wholeBook(world, { state: "approved" });
    const { result, book, refunds } = await redraw(old, { cover: "provider_refused", "page 2": "unsafe" });
    expect(result).toBe("done");
    expect(book.cover).toEqual(old.cover);
    expect(book.pages[1]).toEqual(old.pages[1]);
    expect(book.pages[0]!.picture).not.toEqual(old.pages[0]!.picture);
    expect(refunds).toEqual([]);
  });

  it("fails when no page could be drawn", async () => {
    const old = await wholeBook(world);
    const { result, book, job, refunds } = await redraw(old, { page: "provider_refused" });
    expect(result).toBe("failed");
    expect(job).toMatchObject({ failureCode: "provider_refused", failureMessage: "pictures: page 1: provider_refused" });
    expect(book.pages).toEqual(old.pages);
    expect(book.state).toBe("in_review");
    expect(refunds).toEqual([{ type: "refund", chargedJobId: job.id }]);
  });

  it("fails with the old look kept when the character could not be drawn", async () => {
    const old = await wholeBook(world, { state: "approved" });
    const { result, book, job, refunds } = await redraw(old, { character: "unsafe" });
    expect(result).toBe("failed");
    expect(job.failureCode).toBe("picture_blocked");
    expect(book).toEqual(old);
    expect(refunds).toHaveLength(1);
  });
});

describe.each([
  ["a page's picture", startPagePicture, "page 1", "pictures"],
  ["the cover", startCover, "cover", "cover"],
] as const)("a job for %s", (_, start, part, stage) => {
  const again = (book: Book, fails?: FakeProviders["fails"]) =>
    run(book, start(world.deps, { ...asked(book), pageNumber: 1 }), fails);
  const pictureOf = (book: Book) => (part === "cover" ? book.cover.art : book.pages[0]!.picture);

  it("puts the new picture in place of the old one", async () => {
    const old = await wholeBook(world, { state: "approved" });
    const { result, book, asked, stages } = await again(old);
    expect(result).toBe("done");
    expect(asked).toEqual({ [part]: 1 });
    expect(pictureOf(book)).not.toEqual(pictureOf(old));
    expect(book.state).toBe("in_review");
    expect(stages).toMatchObject([{ kind: stage, status: "done" }]);
  });

  it("fails with the book as it was, still approved", async () => {
    const old = await wholeBook(world, { state: "approved" });
    const { result, book, job, refunds } = await again(old, { [part]: "unsafe" });
    expect(result).toBe("failed");
    expect(job).toMatchObject({ failureCode: "picture_blocked", failureMessage: `${stage}: ${part}: picture_blocked` });
    expect(book).toEqual(old);
    expect(refunds).toHaveLength(1);
  });
});

describe("a job for a page's new words", () => {
  const rewrite = (book: Book, fails?: FakeProviders["fails"]) =>
    run(book, startPageWords(world.deps, { ...asked(book), pageNumber: 1 }), fails);

  it("writes, checks, and reads them", async () => {
    const old = await wholeBook(world);
    const { result, book, asked, stages } = await rewrite(old);
    expect(result).toBe("done");
    expect(asked).toEqual({ "words 1": 1, check: 1, "voice 1": 1 });
    expect(book.pages[0]!.text).not.toBe(old.pages[0]!.text);
    expect(book.pages[0]!.narrations).toMatchObject([{ stale: false }]);
    expect(stages.map((stage) => stage.kind)).toEqual(["story", "voice"]);
  });

  it.each(["words", "check"])("fails with the book as it was when the %s failed", async (part) => {
    const old = await wholeBook(world, { state: "approved" });
    const { result, book, job, refunds } = await rewrite(old, { [part]: "provider_refused" });
    expect(result).toBe("failed");
    expect(job.failureMessage).toBe("story: words 1: provider_refused");
    expect(book).toEqual(old);
    expect(refunds).toHaveLength(1);
  });

  it("is done once the words are saved, also when they could not be read aloud", async () => {
    const old = await wholeBook(world);
    const { result, book, job, refunds } = await rewrite(old, { voice: "provider_refused" });
    expect(result).toBe("done");
    expect(job.failureCode).toBeNull();
    expect(book.pages[0]!.text).not.toBe(old.pages[0]!.text);
    expect(book.pages[0]!.narrations).toMatchObject([{ stale: true }]);
    expect(refunds).toEqual([]);
  });
});

describe("a narration job", () => {
  /** Pages 1 and 2 say each other's words now, so page 1 is asked for as `voice 2`. */
  async function reread(fails?: FakeProviders["fails"]) {
    const old = await wholeBook(world);
    await setPageWords(world.db, old.pages[0]!.id, old.pages[1]!.text);
    await setPageWords(world.db, old.pages[1]!.id, old.pages[0]!.text);
    return run(old, startNarration(world.deps, asked(old)), fails);
  }
  const stale = (book: Book) => book.pages.map((page) => page.narrations[0]!.stale);
  const fresh = [false, false, false, false];

  it("reads the pages whose voice is stale", async () => {
    const { result, book, asked } = await reread();
    expect(result).toBe("done");
    expect(asked).toEqual({ "voice 1": 1, "voice 2": 1 });
    expect(stale(book)).toEqual([false, false, ...fresh]);
  });

  it("is done when one page could be read", async () => {
    const { result, book } = await reread({ "voice 2": "provider_refused" });
    expect(result).toBe("done");
    expect(stale(book)).toEqual([true, false, ...fresh]);
  });

  it("fails when no page could be read", async () => {
    const { result, book, job } = await reread({ voice: "provider_refused" });
    expect(result).toBe("failed");
    expect(job).toMatchObject({ failureCode: "provider_refused", failureMessage: "voice: voice 1: provider_refused" });
    expect(stale(book)).toEqual([true, true, ...fresh]);
  });
});
