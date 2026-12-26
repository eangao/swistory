import type { Book } from "../contract";
import { setPageWords } from "../store";
import type { FailureCode } from "./failures";
import { readJob } from "./job";
import { newPart, type Part, type PartKind } from "./progress";
import { getOpenParts, type OpenParts } from "./read-parts";
import {
  startBook,
  startCharacters,
  startCover,
  startMissingPictures,
  startNarration,
  startPagePicture,
  startPageWords,
  type Started,
} from "./start";
import { addJob, draftBook, jobIdOf, openWorld, runIt, wholeBook } from "./testing";
import { fakeProviders, type FakeProviders } from "./testing-fakes";
import { asked, chargedFor } from "./testing-read";

// What the review screen reads of each page and the cover.

const world = openWorld();
const onPage = (book: Book, pageNumber: number) => ({ ...asked(book), pageNumber });
const quiet = { open: null, failure: null, lastTryFailed: null, newPictureFree: false };

async function read(book: Book): Promise<OpenParts> {
  const parts = await getOpenParts(world, asked(book));
  if (!parts) throw new Error("The book is not there");
  return parts;
}
async function run(
  started: Promise<Started>,
  fails: FakeProviders["fails"] = {},
  before?: (part: string) => Promise<unknown>,
) {
  const jobId = await jobIdOf(started);
  await runIt(world, jobId, fakeProviders(fails, before));
  return jobId;
}
const part = (kind: PartKind, number: number | null, state: Part["state"], code: FailureCode | null = null): Part => ({
  ...newPart(kind, number),
  state,
  code,
});

describe("the open job of a part", () => {
  const kinds = async (book: Book) => {
    const { cover, pages } = await read(book);
    return [cover, ...pages].map((each) => each.open);
  };

  it("is there only for what the job touches", async () => {
    const book = await wholeBook(world);
    expect(await read(book)).toEqual({
      cover: quiet,
      pages: book.pages.map(({ pageNumber }) => ({ pageNumber, ...quiet, wordsFailure: null })),
    });
    await jobIdOf(startPagePicture(world.deps, onPage(book, 2)));
    await jobIdOf(startPageWords(world.deps, onPage(book, 3)));
    await jobIdOf(startCover(world.deps, asked(book)));
    expect(await kinds(book)).toEqual(["cover", null, "page_picture", "page_words", null, null, null]);
  });

  it.each([
    ["book", Array(7).fill("book")],
    ["characters", Array(7).fill("characters")],
    ["narration", [null, ...Array(6).fill("narration")]],
  ] as const)("a whole %s job", async (kind, expected) => {
    const book = await wholeBook(world);
    await addJob(world, book, { kind, state: "running" });
    expect(await kinds(book)).toEqual(expected);
  });
});

describe("the last failure of a picture", () => {
  it("is there until the picture is made, which is free until then", async () => {
    const book = await draftBook(world);
    await run(startBook(world.deps, asked(book)), { "page 2": "unsafe", cover: "provider_refused" });
    const before = await read(book);
    expect(before.cover).toEqual({ ...quiet, failure: "provider_refused", newPictureFree: true });
    expect(before.pages[0]).toEqual({ pageNumber: 1, ...quiet, wordsFailure: null });
    expect(before.pages[1]).toMatchObject({ ...quiet, failure: "picture_blocked", newPictureFree: true });

    const again = await jobIdOf(startPagePicture(world.deps, onPage(book, 2)));
    expect(await chargedFor(world, again)).toEqual([]);
    expect((await read(book)).pages[1]).toMatchObject({ open: "page_picture", failure: "picture_blocked" });
    await runIt(world, again, fakeProviders({ page: "provider_error" }));
    await run(startPagePicture(world.deps, onPage(book, 2)));
    await run(startCover(world.deps, asked(book)));
    const after = await read(book);
    expect(after.cover).toEqual(quiet);
    expect(after.pages[1]).toMatchObject(quiet);
  });

  it("is only the last try's where the old picture was kept, until a newer one is done", async () => {
    const book = await wholeBook(world, { state: "approved" });
    await run(startPagePicture(world.deps, onPage(book, 1)), { page: "unsafe" });
    expect((await read(book)).pages[0]).toMatchObject({ ...quiet, lastTryFailed: "picture_blocked" });
    const again = await jobIdOf(startPagePicture(world.deps, onPage(book, 1)));
    expect((await read(book)).pages[0]).toMatchObject({ open: "page_picture", lastTryFailed: "picture_blocked" });
    await runIt(world, again, fakeProviders());
    expect((await read(book)).pages[0]).toMatchObject(quiet);
  });

  it("is gone as soon as the picture is made, while its job is still open: missing pictures", async () => {
    const book = await draftBook(world);
    await run(startBook(world.deps, asked(book)), { "page 2": "unsafe", cover: "unsafe" });
    const seen: OpenParts[] = [];
    await run(startMissingPictures(world.deps, asked(book)), {}, async (name) => {
      if (name === "page 2") seen.push(await read(book));
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.cover).toEqual({ ...quiet, open: "book" });
    expect(seen[0]!.pages[1]).toMatchObject({ open: "book", failure: "picture_blocked", lastTryFailed: null });
  });

  it("is gone as soon as the picture is made, while its job is still open: a characters job", async () => {
    const book = await wholeBook(world);
    await run(startCover(world.deps, asked(book)), { cover: "unsafe" });
    await run(startPagePicture(world.deps, onPage(book, 1)), { page: "unsafe" });
    const { id: characterId, name } = book.characters[0]!;
    const changes = [{ characterId, name, description: "A tall man with a grey beard and a blue coat." }];
    const seen: OpenParts[] = [];
    await run(startCharacters(world.deps, { ...asked(book), changes }), {}, async (part) => {
      if (part === "page 1") seen.push(await read(book));
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.cover).toEqual({ ...quiet, open: "characters" });
    expect(seen[0]!.pages[0]).toMatchObject({ open: "characters", lastTryFailed: "picture_blocked" });
  });

  it("says that a new one is free where a redraw that was paid for did not arrive", async () => {
    const book = await wholeBook(world);
    await addJob(world, book, {
      kind: "characters",
      state: "done",
      progress: { parts: [part("cover", null, "blocked", "picture_blocked"), part("page", 1, "done")] },
    });
    const { cover, pages } = await read(book);
    expect(cover).toEqual({ ...quiet, lastTryFailed: "picture_blocked", newPictureFree: true });
    expect(pages[0]).toMatchObject(quiet);
    expect(await chargedFor(world, await jobIdOf(startCover(world.deps, asked(book))))).toEqual([]);
  });

  it("is not hidden by a job that ended before it came to the picture", async () => {
    const book = await wholeBook(world);
    await addJob(world, book, {
      kind: "page_picture",
      state: "failed",
      failureCode: "provider_down",
      progress: { parts: [part("page", 2, "failed", "provider_down")] },
    });
    const parts = [part("character", 1, "blocked", "picture_blocked"), newPart("cover"), newPart("page", 2)];
    await addJob(world, book, { kind: "characters", state: "failed", failureCode: "picture_blocked", progress: { parts } });
    const { cover, pages } = await read(book);
    expect(cover.lastTryFailed).toBeNull();
    expect(pages[1]!.lastTryFailed).toBe("provider_down");
  });

  it("is the job's own when the run of a single picture was lost", async () => {
    const book = await wholeBook(world);
    const lost = { state: "failed", failureCode: "run_lost" } as const;
    await addJob(world, book, { kind: "page_picture", ...lost, progress: { parts: [newPart("page", 4)] } });
    await addJob(world, book, { kind: "cover", ...lost, progress: { parts: [newPart("cover")] } });
    const { cover, pages } = await read(book);
    expect([cover, pages[3]!].map((each) => each.lastTryFailed)).toEqual(["run_lost", "run_lost"]);
  });

  it("does not reach back past a new story", async () => {
    const book = await wholeBook(world);
    await addJob(world, book, {
      kind: "book",
      state: "failed",
      progress: { parts: [part("page", 1, "failed", "provider_refused")] },
    });
    await addJob(world, book, { kind: "book", state: "running", progress: { parts: [part("story", null, "done"), newPart("page", 1)] } });
    expect((await read(book)).pages[0]!.lastTryFailed).toBeNull();
  });
});

describe("new words that failed", () => {
  it("are said of their page until they are tried again", async () => {
    const book = await wholeBook(world);
    await run(startPageWords(world.deps, onPage(book, 1)), { words: "provider_refused" });
    const failed = await read(book);
    expect(failed.pages.map((page) => page.wordsFailure)).toEqual(["provider_refused", ...Array(5).fill(null)]);
    expect(failed.pages[0]).toMatchObject(quiet);

    // A voice that is made for the page is not a newer try.
    await setPageWords(world.db, book.pages[0]!.id, book.pages[1]!.text);
    const voice = await run(startNarration(world.deps, onPage(book, 1)));
    expect((await readJob(world.db, voice))!.state).toBe("done");
    expect((await read(book)).pages[0]!.wordsFailure).toBe("provider_refused");
    await run(startPageWords(world.deps, onPage(book, 1)));
    expect((await read(book)).pages[0]!.wordsFailure).toBeNull();
  });
});

it("is null for another account and an id that is not one", async () => {
  const book = await wholeBook(world);
  const nobody = [{ accountId: crypto.randomUUID() }, { accountId: "nobody" }, { bookId: "no-such-book" }];
  for (const wrong of nobody) expect(await getOpenParts(world, { ...asked(book), ...wrong })).toBeNull();
});
