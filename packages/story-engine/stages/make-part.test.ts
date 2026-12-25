import { providerCalls } from "@swistory/shared/db/schema";
import { asc, eq } from "drizzle-orm";
import type { Book } from "../contract";
import { ProviderError, resolveProvider } from "../providers";
import { getBook, setPageWords } from "../store";
import type { PartContext } from "./call";
import { readJob } from "./job";
import { makePart } from "./make-part";
import { newPart, type Part } from "./progress";
import { openWorld, startedRun, wholeBook, writtenBook } from "./testing";
import type { Overrides } from "./testing-fakes";

const world = openWorld();
const picture = resolveProvider("picture", {});
const voice = resolveProvider("voice", {});
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const outage = () => new ProviderError("provider_unavailable", "The shepherd is out: https://example.com/?sig=1");
const page = newPart("page", 1);
const reading = newPart("voice", 1);

const start = (book: Book, ...parts: Part[]) => startedRun(world, book, { kind: "book", progress: { parts } });
const progressOf = async ({ run }: PartContext) => (await readJob(world.db, run.jobId))!.progress;
const callsOf = ({ run }: PartContext) =>
  world.db.select().from(providerCalls).where(eq(providerCalls.jobId, run.jobId)).orderBy(asc(providerCalls.startedAt));

/** Draws page 1, with the drawing failing as many times as there are errors. */
async function drawAfter(...errors: Error[]) {
  const ctx = await start(await writtenBook(world), page);
  const pagePicture: typeof picture.pagePicture = async (input, context) => {
    const error = errors.shift();
    if (error) throw error;
    return picture.pagePicture(input, context);
  };
  const deps = world.runDeps({ adapters: { picture: { pagePicture } } });
  return { ctx, result: await makePart({ ...ctx, deps }, page) };
}

describe("the tries", () => {
  it("gives up on an outage after three, and says so with no word of the provider's", async () => {
    const { ctx, result } = await drawAfter(outage(), outage(), outage(), outage());
    expect(result).toBe("failed");
    expect(world.waits).toEqual([2000, 8000]);
    expect((await callsOf(ctx)).map((call) => call.errorCode)).toEqual(Array(3).fill("provider_unavailable"));
    expect((await progressOf(ctx)).parts).toEqual([{ ...page, state: "failed", code: "provider_down" }]);
    expect(world.logs).toEqual([
      { event: "part_failed", jobId: ctx.run.jobId, part: "page", number: 1, code: "provider_down" },
    ]);
  });

  it("goes on when the third works", async () => {
    const { ctx, result } = await drawAfter(outage(), outage());
    expect(result).toBe("done");
    expect(world.waits).toEqual([2000, 8000]);
    expect((await callsOf(ctx)).map((call) => call.status)).toEqual(["failed", "failed", "done", "done"]);
  });

  it.each([
    ["provider_refused", "provider_refused"],
    ["provider_timeout", "provider_problem"],
    ["invalid_output", "provider_problem"],
  ] as const)("does not try again after %s", async (thrown, code) => {
    const { ctx, result } = await drawAfter(new ProviderError(thrown, "No."));
    expect(result).toBe("failed");
    expect(world.waits).toEqual([]);
    expect(await callsOf(ctx)).toHaveLength(1);
    expect((await progressOf(ctx)).parts[0]).toMatchObject({ code });
  });

  it("gives each call its time and the run's signal", async () => {
    const ctx = await start(await writtenBook(world), page);
    const pagePicture = vi.fn(picture.pagePicture);
    const { signal } = new AbortController();
    await makePart({ ...ctx, signal, deps: world.runDeps({ adapters: { picture: { pagePicture } } }) }, page);
    expect(pagePicture.mock.calls[0]![1]).toEqual({ signal, timeoutMs: 180_000 });
  });
});

describe("our own errors", () => {
  it("go through, with the file taken away again", async () => {
    const ctx = await start(await writtenBook(world), page);
    const ours = new Error("The store is down");
    const removed: string[] = [];
    const files: Overrides["files"] = {
      put: async () => {
        throw ours;
      },
      remove: async (key) => void removed.push(key),
    };
    await expect(makePart({ ...ctx, deps: world.runDeps({ files }) }, page)).rejects.toBe(ours);
    expect(removed).toEqual([expect.stringMatching(/\/page-1-/)]);
    expect((await progressOf(ctx)).parts[0]).toMatchObject({ state: "making", code: null });
  });
});

describe("parts made side by side", () => {
  it("each keep their own mark and their own picture", async () => {
    const book = await writtenBook(world);
    const parts = [1, 2, 3].map((number) => newPart("page", number));
    const ctx = await start(book, ...parts, newPart("page", 4));
    const pagePicture: typeof picture.pagePicture = (input, context) => {
      if (input.scene === book.pages[1]!.illustrationPrompt) throw new ProviderError("provider_refused", "No.");
      return picture.pagePicture(input, context);
    };
    const deps = world.runDeps({ adapters: { picture: { pagePicture } } });
    expect(await Promise.all(parts.map((part) => makePart({ ...ctx, deps }, part)))).toEqual(["done", "failed", "done"]);
    const states = ["done", "failed", "done", "waiting"];
    expect((await progressOf(ctx)).parts.map((part) => part.state)).toEqual(states);
    expect((await read(book)).pages.slice(0, 4).map((each) => each.pictureState)).toEqual([
      "ready",
      "failed",
      "ready",
      "waiting",
    ]);
  });
});

describe("a voice", () => {
  it("reads the page in the job's voice, and the old sound goes", async () => {
    const book = await wholeBook(world);
    const [old] = book.pages[0]!.narrations;
    const ctx = await start(book, reading);
    const narrate = vi.fn(voice.narrate);
    expect(await makePart({ ...ctx, deps: world.runDeps({ adapters: { voice: { narrate } } }) }, reading)).toBe("done");
    expect(narrate.mock.calls[0]![0]).toEqual({ text: book.pages[0]!.text, voiceId: old!.voiceId, language: "en" });
    const [now, ...others] = (await read(book)).pages[0]!.narrations;
    expect(others).toEqual([]);
    expect(now).toMatchObject({ voiceId: old!.voiceId, stale: false });
    expect(now!.audio.key).toMatch(new RegExp(`^books/${book.id}/page-1-.*mp3$`));
    expect(await world.files.get(now!.audio.key)).not.toBeNull();
    expect(await world.files.get(old!.audio.key)).toBeNull();
    expect((await progressOf(ctx)).picturesStarted).toBe(false);
  });

  it.each(["The \u0000", "The \ud83d"])("with a timing the database cannot hold is the provider's problem", async (text) => {
    const book = await writtenBook(world);
    const ctx = await start(book, reading);
    const narrate: typeof voice.narrate = async (input, context) => {
      const result = await voice.narrate(input, context);
      return { ...result, output: { ...result.output, words: [{ text, startMs: 0, endMs: 1 }] } };
    };
    const deps = world.runDeps({ adapters: { voice: { narrate } } });
    expect(await makePart({ ...ctx, deps }, reading)).toBe("failed");
    expect((await progressOf(ctx)).parts[0]).toMatchObject({ code: "provider_problem" });
  });

  it("is saved as stale when the words changed while it was read", async () => {
    const book = await writtenBook(world);
    const ctx = await start(book, reading);
    const narrate: typeof voice.narrate = async (input, context) => {
      await setPageWords(world.db, book.pages[0]!.id, "Other words.");
      return voice.narrate(input, context);
    };
    expect(await makePart({ ...ctx, deps: world.runDeps({ adapters: { voice: { narrate } } }) }, reading)).toBe("done");
    expect((await read(book)).pages[0]!.narrations).toMatchObject([{ stale: true }]);
  });
});
