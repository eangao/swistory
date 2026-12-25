import type { Book, BookChoices } from "../contract";
import { approveCover, approvePage, getBook } from "../store";
import { startBook } from "./start";
import { draftBook, filesOf, honestyChoices, jobIdOf, openWorld, rowsOf, runIt } from "./testing";
import { fakeProviders, gate } from "./testing-fakes";

// Whole books, from the start to the end.

const world = openWorld();
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const start = (book: Book) => jobIdOf(startBook(world.deps, { accountId: world.accountId, bookId: book.id }));
const times = <T>(count: number, value: T): T[] => Array<T>(count).fill(value);

const KINDS: [string, Partial<BookChoices>][] = [
  ["Bible story", {}],
  ["character-building story", honestyChoices],
];
const BOOKS = KINDS.flatMap(([name, choices]) => ([6, 14] as const).map((pageCount) => ({ name, choices, pageCount })));

describe("a whole book", () => {
  it.each(BOOKS)("a $name of $pageCount pages is made in order, and is ready to check", async ({ choices, pageCount }) => {
    const draft = await draftBook(world, { ...choices, pageCount });
    const jobId = await start(draft);
    const providers = fakeProviders();
    expect(await runIt(world, jobId, providers)).toEqual({ result: "done" });

    const book = await read(draft);
    const isBible = book.kind === "bible";
    const inOrder = providers.calls.filter((call) => !call.safety).map((call) => call.part);
    const story = isBible ? ["story", "check"] : ["story"];
    expect(inOrder.slice(0, story.length + 3)).toEqual([...story, "character 1", "character 2", "cover"]);
    expect(inOrder.slice(story.length + 3).map((part) => part.split(" ")[0])).toEqual([
      ...times(pageCount, "page"),
      ...times(pageCount, "voice"),
    ]);
    expect(providers.calls.filter((call) => call.safety)).toHaveLength(pageCount + 3);

    expect(book.state).toBe("in_review");
    expect(book.pages).toHaveLength(pageCount);
    expect(book.faithfulness).toEqual(isBible ? [expect.objectContaining({ pageNumber: 2 })] : null);
    expect(book.characters.every((character) => character.referenceState === "ready")).toBe(true);
    expect(book.cover.artState).toBe("ready");
    expect(book.pages.every((page) => page.pictureState === "ready" && page.narrations.length === 1)).toBe(true);
    expect(world.stored()).toEqual(filesOf(book));
    expect(world.stored()).toHaveLength(3 + 2 * pageCount);
    expect(world.stored().every((key) => key.startsWith(`books/${book.id}/`))).toBe(true);

    const { job, stages, calls } = await rowsOf(world, jobId);
    expect(job).toMatchObject({ state: "done", failureCode: null, failureMessage: null, runId: "run-1" });
    expect(job.progress.parts.every((part) => part.state === "done")).toBe(true);
    const made = (count: number) => ({ made: count, failed: 0, blocked: 0 });
    expect(stages.map(({ kind, attempt, status, output }) => ({ kind, attempt, status, output }))).toEqual([
      { kind: "story", attempt: 1, status: "done", output: made(story.length) },
      { kind: "characters", attempt: 1, status: "done", output: made(2) },
      { kind: "cover", attempt: 1, status: "done", output: made(1) },
      { kind: "pictures", attempt: 1, status: "done", output: made(pageCount) },
      { kind: "voice", attempt: 1, status: "done", output: made(pageCount) },
    ]);
    expect(calls).toHaveLength(providers.calls.length);
    expect(calls.every((call) => call.status === "done")).toBe(true);
    expect(world.credits.calls).toEqual([{ type: "charge", jobId, priceCode: `cost:book:${pageCount}` }]);
    expect(world.logs).toEqual([]);
  });

  it("makes three pages and three voices at once, never more, and anything else alone", async () => {
    const jobId = await start(await draftBook(world, { pageCount: 14 }));
    const out: Record<string, number> = {};
    const most: Record<string, number> = {};
    const three: Record<string, ReturnType<typeof gate>> = { page: gate(), voice: gate() };
    const providers = fakeProviders({}, async (part) => {
      const kind = part.split(" ")[0]!;
      out[kind] = (out[kind] ?? 0) + 1;
      most[kind] = Math.max(most[kind] ?? 0, out[kind]);
      // The first ones wait for a third, and then a little longer, so that a fourth would be seen.
      if (out[kind] === 3) three[kind]?.open();
      await three[kind]?.opened;
      await new Promise((resolve) => setTimeout(resolve, 20));
      out[kind] -= 1;
    });
    expect(await runIt(world, jobId, providers)).toEqual({ result: "done" });
    expect(most).toEqual({ story: 1, check: 1, character: 1, cover: 1, page: 3, voice: 3 });
  });

  it("is approved at once when every page and the cover were approved while the voices were made", async () => {
    const draft = await draftBook(world);
    const jobId = await start(draft);
    let isApproved = false;
    const providers = fakeProviders({}, async (part) => {
      if (!part.startsWith("voice") || isApproved) return;
      isApproved = true;
      const book = await read(draft);
      await approveCover(world.db, book.id, book);
      for (const page of book.pages) await approvePage(world.db, page.id, page);
    });
    expect(await runIt(world, jobId, providers)).toEqual({ result: "done" });
    expect((await read(draft)).state).toBe("approved");
  });
});
