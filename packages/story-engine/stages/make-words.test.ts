import { accounts, providerCalls } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import { lookUpPassage } from "../bible";
import type { Book, MethodInput, StoryDraft } from "../contract";
import { ProviderError, resolveProvider } from "../providers";
import { honestyDraft, sampleDraft } from "../sample/book";
import { getBook } from "../store";
import { readJob } from "./job";
import { makePart } from "./make-part";
import { newPart, type Progress } from "./progress";
import { draftBook, honestyChoices, openWorld, startedRun, wholeBook, writtenBook } from "./testing";
import type { Overrides } from "./testing-fakes";

const world = openWorld();
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const answer = <T>(output: T) => async () => ({ output, costUsd: 0, providerRequestId: null });
const LONG = "word ".repeat(26).trim();

const setChurch = (church: string) =>
  world.db.update(accounts).set({ settings: { church } }).where(eq(accounts.id, world.accountId));

async function start(book: Book, parts: Progress["parts"], adapters: Overrides["adapters"] = {}) {
  const ctx = await startedRun(world, book, { kind: parts[0]!.kind === "words" ? "page_words" : "book", progress: { parts } });
  return {
    ctx: { ...ctx, deps: world.runDeps({ adapters }) },
    progress: async () => (await readJob(world.db, ctx.run.jobId))!.progress,
    calls: () => world.db.select().from(providerCalls).where(eq(providerCalls.jobId, ctx.run.jobId)),
  };
}

describe("the story", () => {
  const story = newPart("story");

  it("writes a Bible story from its passage, and adds what follows it", async () => {
    const book = await draftBook(world);
    const asked: MethodInput<"story", "writeStory">[] = [];
    const { ctx, progress } = await start(book, [story, newPart("check")], {
      story: {
        writeStory: (input, context) => {
          asked.push(input);
          return resolveProvider("story", {}).writeStory(input, context);
        },
      },
    });
    expect(await makePart(ctx, story)).toBe("done");

    const passage = await lookUpPassage("Luke 15:3-7", "web");
    expect(asked).toEqual([
      expect.objectContaining({
        kind: "bible",
        plan: book.storyPlan,
        scriptureRef: "Luke 15:3-7",
        passageText: passage.found && passage.text,
      }),
    ]);
    expect(await read(book)).toMatchObject({ title: sampleDraft.title, faithfulness: null });
    const { parts, picturesStarted } = await progress();
    expect(parts.map((part) => `${part.kind} ${part.number ?? ""} ${part.state}`)).toEqual([
      "story  done",
      "check  waiting",
      ...[1, 2].map((n) => `character ${n} waiting`),
      "cover  waiting",
      ...[1, 2, 3, 4, 5, 6].map((n) => `page ${n} waiting`),
      ...[1, 2, 3, 4, 5, 6].map((n) => `voice ${n} waiting`),
    ]);
    expect(picturesStarted).toBe(false);
  });

  it("leaves no story word and no address in the progress", async () => {
    const { ctx, progress } = await start(await draftBook(world), [story]);
    await makePart(ctx, story);
    const text = JSON.stringify(await progress());
    for (const word of ["hepherd", "sheep", "Luke", "http", "mock:", "memory:"]) expect(text).not.toContain(word);
  });

  it("writes a character-building story with no passage", async () => {
    const book = await draftBook(world, honestyChoices);
    const { ctx, calls } = await start(book, [story]);
    expect(await makePart(ctx, story)).toBe("done");
    expect((await read(book)).title).toBe(honestyDraft.title);
    expect(await calls()).toMatchObject([
      { capability: "story", status: "done", accountId: world.accountId, bookId: book.id, stageId: ctx.stageId },
    ]);
  });

  it("removes the files of the story it replaces", async () => {
    const book = await wholeBook(world, { state: "making" });
    const { ctx } = await start(book, [story]);
    expect(await makePart(ctx, story)).toBe("done");
    const old = [book.cover.art!, book.characters[0]!.reference!, book.pages[5]!.picture!, book.pages[0]!.narrations[0]!.audio];
    for (const { key } of old) expect(await world.files.get(key), key).toBeNull();
  });

  it("fails with passage_missing, and asks no provider, when there is no such passage", async () => {
    const book = await draftBook(world, { scriptureRef: "Luke 99:1" });
    const { ctx, progress, calls } = await start(book, [story]);
    expect(await makePart(ctx, story)).toBe("failed");
    expect((await progress()).parts).toEqual([{ ...story, state: "failed", code: "passage_missing" }]);
    expect(await calls()).toEqual([]);
  });

  it.each<[string, StoryDraft]>([
    ["too few pages", { ...sampleDraft, pages: sampleDraft.pages.slice(1) }],
    ["a page over its band's words", { ...sampleDraft, pages: sampleDraft.pages.map((page) => ({ ...page, text: LONG })) }],
  ])("does not save a draft with %s", async (_, draft) => {
    const book = await draftBook(world);
    const { ctx, progress } = await start(book, [story], { story: { writeStory: answer(draft) } });
    expect(await makePart(ctx, story)).toBe("failed");
    expect((await progress()).parts).toEqual([{ ...story, state: "failed", code: "provider_problem" }]);
    expect((await read(book)).pages).toEqual([]);
  });
});

describe("an answer with text the database cannot hold", () => {
  const story = newPart("story");
  const check = newPart("check");
  const bad = { "a null character": "The \u0000 sheep", "half a character": "The \ud83d sheep" };

  it.each(Object.entries(bad))("is the provider's problem: %s in a story", async (_, title) => {
    const book = await draftBook(world);
    const { ctx, progress, calls } = await start(book, [story], {
      story: { writeStory: answer({ ...sampleDraft, title }) },
    });
    expect(await makePart(ctx, story)).toBe("failed");
    expect((await progress()).parts).toEqual([{ ...story, state: "failed", code: "provider_problem" }]);
    expect(await calls()).toMatchObject([{ status: "failed", errorCode: "invalid_output" }]);
    expect((await read(book)).pages).toEqual([]);
  });

  it.each(Object.entries(bad))("is the provider's problem: %s in a note", async (_, note) => {
    const { ctx, progress } = await start(await writtenBook(world), [check], {
      faithfulness: { check: answer([{ pageNumber: 1, note }]) },
    });
    expect(await makePart(ctx, check)).toBe("failed");
    expect((await progress()).parts[0]).toMatchObject({ code: "provider_problem" });
  });
});

describe("the faithfulness check", () => {
  const check = newPart("check");

  it("sends the passage and every page, and saves what it found", async () => {
    const book = await writtenBook(world);
    const { ctx, progress, calls } = await start(book, [check]);
    expect(await makePart(ctx, check)).toBe("done");
    expect((await read(book)).faithfulness).toMatchObject([{ pageNumber: 2 }]);
    expect((await progress()).parts).toEqual([{ ...check, state: "done" }]);
    const passage = await lookUpPassage("Luke 15:3-7", "web");
    expect((await calls())[0]!.request).toMatchObject({
      input: { passageText: passage.found && passage.text, pages: book.pages.map((page) => page.text) },
    });
  });

  it("fails on a note for a page the book does not have", async () => {
    const book = await writtenBook(world);
    const { ctx, progress } = await start(book, [check], {
      faithfulness: { check: answer([{ pageNumber: 99, note: "Not there." }]) },
    });
    expect(await makePart(ctx, check)).toBe("failed");
    expect((await progress()).parts[0]).toMatchObject({ code: "provider_problem" });
    expect((await read(book)).faithfulness).toBeNull();
  });
});

describe("a page's new words", () => {
  const words = newPart("words", 3);
  const text = "The shepherd went out to look.";

  it("saves them with the notes of a check made on the book with them in place", async () => {
    const book = await wholeBook(world, { state: "approved" });
    const { ctx, calls } = await start(book, [words], {
      rewrite: { rewritePage: answer({ text }) },
      faithfulness: { check: answer([{ pageNumber: 3, note: "New." }, { pageNumber: 5, note: "Another page's." }]) },
    });
    expect(await makePart(ctx, words)).toBe("done");

    const now = await read(book);
    expect(now).toMatchObject({ state: "in_review", faithfulness: [book.faithfulness![0], { pageNumber: 3, note: "New." }] });
    expect(now.pages[2]).toMatchObject({ text, approved: false, picture: book.pages[2]!.picture });
    const request = (await calls()).find((call) => call.capability === "faithfulness")!.request;
    expect(request).toMatchObject({ input: { pages: book.pages.map((page, i) => (i === 2 ? text : page.text)) } });
  });

  it("asks for no check on a character-building story", async () => {
    const book = await wholeBook(world, { choices: honestyChoices });
    const { ctx, calls } = await start(book, [words]);
    expect(await makePart(ctx, words)).toBe("done");
    expect((await read(book)).pages[2]!.text).not.toBe(book.pages[2]!.text);
    expect((await calls()).map((call) => call.capability)).toEqual(["rewrite"]);
  });

  const down = async () => {
    throw new ProviderError("provider_unavailable", "The shepherd is out");
  };
  it.each<[string, Overrides["adapters"], string]>([
    ["the check cannot be run", { rewrite: { rewritePage: answer({ text }) }, faithfulness: { check: down } }, "provider_down"],
    [
      "the check names a page that is not there",
      { rewrite: { rewritePage: answer({ text }) }, faithfulness: { check: answer([{ pageNumber: 7, note: "No." }]) } },
      "provider_problem",
    ],
    ["they are over the band's words", { rewrite: { rewritePage: answer({ text: LONG }) } }, "provider_problem"],
  ])("changes neither the words nor the notes when %s", async (_, adapters, code) => {
    const book = await wholeBook(world, { state: "approved" });
    const { ctx, progress } = await start(book, [words], adapters);
    expect(await makePart(ctx, words)).toBe("failed");
    expect((await progress()).parts).toEqual([{ ...words, state: "failed", code }]);
    expect(await read(book)).toEqual(book);
  });
});

describe("the family's church", () => {
  const story = newPart("story");
  const check = newPart("check");
  const words = newPart("words", 3);
  const kinds = [
    ["bible", {}],
    ["character", honestyChoices],
  ] as const;
  const inputs = (rows: { capability: string; request: unknown }[]) =>
    Object.fromEntries(rows.map(({ capability, request }) => [capability, (request as { input: object }).input]));

  it.each(kinds)("is given to the story and to a rewrite, and never to the check (%s)", async (kind, choices) => {
    await setChurch("Catholic");
    const written = await start(await draftBook(world, choices), [story, check]);
    expect(await makePart(written.ctx, story)).toBe("done");
    expect(inputs(await written.calls()).story).toMatchObject({ kind, church: "Catholic" });

    const rewritten = await start(await wholeBook(world, { choices }), [words]);
    expect(await makePart(rewritten.ctx, words)).toBe("done");
    const { rewrite, faithfulness } = inputs(await rewritten.calls());
    expect(rewrite).toMatchObject({ kind, church: "Catholic" });
    if (kind === "bible") expect(faithfulness).toHaveProperty("pages");
    expect(faithfulness ?? {}).not.toHaveProperty("church");
  });

  it("is not given to the check that follows a story", async () => {
    await setChurch("Catholic");
    const { ctx, calls } = await start(await writtenBook(world), [check]);
    expect(await makePart(ctx, check)).toBe("done");
    const { faithfulness } = inputs(await calls());
    expect(faithfulness).toHaveProperty("pages");
    expect(faithfulness).not.toHaveProperty("church");
  });

  it.each(kinds)("is left out when there is none (%s)", async (_, choices) => {
    const written = await start(await draftBook(world, choices), [story]);
    await makePart(written.ctx, story);
    const rewritten = await start(await wholeBook(world, { choices }), [words]);
    await makePart(rewritten.ctx, words);
    const asked = { ...inputs(await written.calls()), ...inputs(await rewritten.calls()) };
    for (const each of [asked.story, asked.rewrite]) {
      expect(each).toHaveProperty("kind");
      expect(each).not.toHaveProperty("church");
    }
  });

  it("is the one set now, not the one the story was written with", async () => {
    await setChurch("Catholic");
    const book = await draftBook(world, honestyChoices);
    const written = await start(book, [story]);
    await makePart(written.ctx, story);
    expect(inputs(await written.calls()).story).toMatchObject({ church: "Catholic" });

    await setChurch("Iglesia ni Cristo");
    const page = newPart("words", 1);
    const rewritten = await start(await read(book), [page]);
    expect(await makePart(rewritten.ctx, page)).toBe("done");
    expect(inputs(await rewritten.calls()).rewrite).toMatchObject({ church: "Iglesia ni Cristo" });
  });
});

describe("how Jesus is shown", () => {
  const story = newPart("story");

  it.each([
    [{}, "face"],
    [{ jesusDepiction: null }, "face"],
    [{ jesusDepiction: "no-face" }, "no-face"],
    [{ jesusDepiction: "not-drawn", church: "Catholic" }, "not-drawn"],
  ])("is given to the story: %j", async (settings, jesus) => {
    await world.db.update(accounts).set({ settings }).where(eq(accounts.id, world.accountId));
    const { ctx, calls } = await start(await draftBook(world), [story]);
    expect(await makePart(ctx, story)).toBe("done");
    expect((await calls())[0]!.request).toMatchObject({ input: { jesus } });
  });
});
