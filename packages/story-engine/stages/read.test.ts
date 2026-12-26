import { addAuthUser } from "@swistory/shared/db/testing";
import { ensureAccount, getBook } from "../store";
import { cancelMaking } from "./cancel";
import { newPart } from "./progress";
import { getMaking } from "./read";
import { startBook } from "./start";
import { addJob, draftBook, honestyChoices, jobIdOf, openWorld, wholeBook } from "./testing";
import { asked, brief, filmed, look, watchedAddresses } from "./testing-read";

// What the making screen reads while a book is made for the first time.

const world = openWorld();
const waiting = Array<string>(6).fill("waiting");
const ready = Array<string>(6).fill("ready");

describe("a book being made", () => {
  it.each([
    ["Bible", {}],
    ["character-building", honestyChoices],
  ])("moves forward part by part: a %s story", async (_, choices) => {
    const book = await draftBook(world, choices);
    const jobId = await jobIdOf(startBook(world.deps, asked(book)));
    const queued = await look(world, book);
    expect(queued).toMatchObject({ jobId, kind: "book", mode: "whole", status: "making", failureCode: null, next: null });
    const nothing = { characters: "waiting 0/0", pictures: "waiting 0/7", voice: "waiting 0/6", cover: "waiting", pages: waiting };
    expect(brief(queued)).toEqual({ story: "waiting 0/1", ...nothing });

    const { at, seen, after } = await filmed(world, book, jobId);
    expect(brief(at("story"))).toEqual({ story: "making 0/1", ...nothing });
    // Until it is checked, a Bible story is not written.
    const story = { story: "done 1/1", pictures: "waiting 0/7", voice: "waiting 0/6", cover: "waiting", pages: waiting };
    if (book.kind === "bible") {
      expect(brief(at("check"))).toEqual({ ...story, story: "making 0/1", characters: "waiting 0/2" });
    }
    const of = after.steps.characters!.of;
    expect(of).toBeGreaterThan(0);
    expect(brief(at("character 1"))).toEqual({ ...story, characters: `making 0/${of}` });
    const drawn = { ...story, characters: `done ${of}/${of}` };
    expect(brief(at("cover"))).toEqual({ ...drawn, pictures: "making 0/7", cover: "drawing" });
    expect(brief(at("page 1"))).toMatchObject({ ...drawn, pictures: "making 1/7", cover: "ready", pages: { 0: "drawing" } });
    expect(brief(at("voice 1"))).toMatchObject({ pictures: "done 7/7", voice: "making 0/6", pages: ready });

    const counts = seen.map(({ making: { steps } }) => Object.values(steps).reduce((sum, step) => sum + step!.done, 0));
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(brief(after)).toEqual({
      ...drawn,
      pictures: "done 7/7",
      voice: "done 6/6",
      cover: "ready",
      pages: ready,
    });
    expect(after).toMatchObject({ status: "done", failureCode: null, next: null });
    expect(after.pages.map((page) => page.pageNumber)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("says whether it can be cancelled, and whether the credits come back, as the cancel then does", async () => {
    const book = await draftBook(world);
    const jobId = await jobIdOf(startBook(world.deps, asked(book)));
    const { at, after } = await filmed(world, book, jobId, {}, async (part) => {
      if (part === "cover") expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: false });
    });
    expect(at("check").cancel).toEqual({ allowed: true, creditsBack: true });
    expect(at("character 1").cancel).toEqual({ allowed: true, creditsBack: false });
    expect(at("cover").cancel).toEqual({ allowed: true, creditsBack: false });
    expect(after.cancel).toEqual({ allowed: false, creditsBack: false });

    const free = await wholeBook(world);
    const mode = "missing_pictures";
    await addJob(world, free, { kind: "book", progress: { mode, parts: [newPart("cover")] } });
    expect((await look(world, free)).cancel).toEqual({ allowed: true, creditsBack: false });
  });

  it("is done with gaps where a voice, a page, or the cover could not be made", async () => {
    const book = await draftBook(world);
    const jobId = await jobIdOf(startBook(world.deps, asked(book)));
    const fails = { cover: "unsafe", "page 2": "provider_refused", voice: "provider_refused" } as const;
    const { at, after } = await filmed(world, book, jobId, fails);
    expect(brief(at("page 1"))).toMatchObject({ pictures: "making 0/7", cover: "failed" });
    expect(brief(after)).toMatchObject({
      pictures: "done_with_gaps 5/7",
      voice: "done_with_gaps 0/6",
      cover: "failed",
      pages: ["ready", "failed", "ready", "ready", "ready", "ready"],
    });
    expect(after.status).toBe("done");
    expect([after.cover.picture, after.pages[1]!.picture]).toEqual([null, null]);
  });

  it("asks for the address of a ready picture only, for an hour, and names it by its key", async () => {
    const book = await draftBook(world);
    const jobId = await jobIdOf(startBook(world.deps, asked(book)));
    const { files, asked: addresses } = watchedAddresses(world.files);
    const { after } = await filmed(world, book, jobId, { "page 2": "unsafe" }, async (part) => {
      if (part !== "cover") return;
      await look({ db: world.db, files }, book);
      expect(addresses).toEqual([]);
    });
    await look({ db: world.db, files }, book);
    const made = (await getBook(world.db, book.id))!;
    const keys = [made.cover.art!.key, ...made.pages.flatMap((page) => (page.picture ? [page.picture.key] : []))];
    expect(keys).toHaveLength(6);
    expect(addresses).toEqual(keys.map((key) => ({ key, seconds: 3600 })));
    expect(after.cover.picture).toEqual({ key: keys[0], url: `memory:${keys[0]}` });
  });

  it("holds none of the book's words", async () => {
    const book = await wholeBook(world);
    await addJob(world, book, { kind: "book", state: "done" });
    const view = JSON.stringify(await look(world, book));
    const words = [
      book.title,
      book.idea,
      book.storyPlan,
      book.cover.illustrationPrompt,
      ...book.characters.flatMap((each) => [each.name, each.description]),
      ...book.pages.flatMap((page) => [page.text, page.illustrationPrompt, page.tapTarget.label]),
      ...book.questions,
      ...book.faithfulness!.map((each) => each.note),
    ];
    for (const each of words) expect(view).not.toContain(each);
  });
});

describe("nothing to read", () => {
  it("is null for another account, an id that is not one, and a book that had no such job", async () => {
    const book = await wholeBook(world);
    const read = (more: Partial<ReturnType<typeof asked>> = {}) => getMaking(world, { ...asked(book), ...more });
    await addJob(world, book, { kind: "cover", state: "done" });
    expect(await read()).toBeNull();

    await addJob(world, book, { kind: "book", state: "done" });
    expect(await read()).not.toBeNull();
    const other = await addAuthUser(world.test.client);
    await ensureAccount(world.db, { id: other, email: "other@example.com" });
    expect(await read({ accountId: other })).toBeNull();
    expect(await read({ accountId: "nobody" })).toBeNull();
    expect(await read({ bookId: "no-such-book" })).toBeNull();
    expect(await read({ bookId: crypto.randomUUID() })).toBeNull();
  });
});
