import { jobs, providerCalls } from "@swistory/shared/db/schema";
import { asc, eq } from "drizzle-orm";
import type { Book } from "../contract";
import { ProviderError, resolveProvider } from "../providers";
import { deleteBook, getBook, setPageWords } from "../store";
import type { PartContext } from "./call";
import { endJob } from "./end";
import { JobEnded, readJob } from "./job";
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
const giveAway = ({ run }: PartContext) => world.db.update(jobs).set({ runId: "run-2" }).where(eq(jobs.id, run.jobId));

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

describe("a run that lost its job", () => {
  it("makes no further try after the wait in which it lost it", async () => {
    const ctx = await start(await writtenBook(world), page);
    const pagePicture = vi.fn(async () => {
      throw outage();
    });
    const deps = world.runDeps({ adapters: { picture: { pagePicture } } });
    const wait = async () => void (await giveAway(ctx));
    await expect(makePart({ ...ctx, deps: { ...deps, wait } }, page)).rejects.toThrow(JobEnded);
    expect(pagePicture).toHaveBeenCalledTimes(1);
    expect(await callsOf(ctx)).toHaveLength(1);
  });

  it("makes no second drawing, and no check", async () => {
    const unsafe = { output: { safe: false, reasons: [] }, costUsd: 0, providerRequestId: null };
    for (const lostIn of ["check", "drawing"]) {
      const ctx = await start(await writtenBook(world), page);
      const pagePicture = vi.fn<typeof picture.pagePicture>(async (input, context) => {
        if (lostIn === "drawing") await giveAway(ctx);
        return picture.pagePicture(input, context);
      });
      const check = vi.fn(async () => {
        await giveAway(ctx);
        return unsafe;
      });
      const deps = world.runDeps({ adapters: { picture: { pagePicture }, picture_check: { check } } });
      await expect(makePart({ ...ctx, deps }, page), lostIn).rejects.toThrow(JobEnded);
      expect(pagePicture, lostIn).toHaveBeenCalledTimes(1);
      expect(check, lostIn).toHaveBeenCalledTimes(lostIn === "check" ? 1 : 0);
    }
  });

  it.each<[string, (ctx: PartContext) => Promise<unknown>]>([
    ["was cancelled", ({ run }) => endJob(world.deps, run.jobId, { state: "cancelled" })],
    ["went to another run", giveAway],
    ["lost its book", ({ job }) => deleteBook(world.db, world.files, job.bookId)],
  ])("saves nothing and leaves no file when the job %s while the call was out", async (_, lose) => {
    const book = await writtenBook(world);
    const ctx = await start(book, reading);
    const puts: string[] = [];
    const deps = world.runDeps({
      adapters: {
        voice: {
          narrate: async (input, context) => {
            await lose(ctx);
            return voice.narrate(input, context);
          },
        },
      },
      files: {
        put: async (key, bytes, mimeType) => {
          puts.push(key);
          await world.files.put(key, bytes, mimeType);
        },
      },
    });
    await expect(makePart({ ...ctx, deps }, reading)).rejects.toThrow(JobEnded);
    expect(puts).toHaveLength(1);
    expect(await world.files.get(puts[0]!)).toBeNull();
    expect((await getBook(world.db, book.id))?.pages[0]!.narrations ?? []).toEqual([]);
    expect(world.logs).toEqual([]);
  });
});

describe("a run told to stop", () => {
  it.each(["returns", "throws"])("stops in the wait, when the wait %s, and marks nothing failed", async (how) => {
    const ctx = await start(await writtenBook(world), page);
    const stop = new AbortController();
    const pagePicture = vi.fn(async () => {
      throw outage();
    });
    const wait = async (_ms: number, signal?: AbortSignal) => {
      stop.abort();
      if (how === "throws") signal?.throwIfAborted();
    };
    const deps = { ...world.runDeps({ adapters: { picture: { pagePicture } } }), wait };
    await expect(makePart({ ...ctx, signal: stop.signal, deps }, page)).rejects.toThrow(JobEnded);
    expect(pagePicture).toHaveBeenCalledTimes(1);
    expect((await progressOf(ctx)).parts[0]).toMatchObject({ state: "making", code: null });
  });

  it("does not count what the stopped call says as a failure, and opens no other", async () => {
    const ctx = await start(await writtenBook(world), page);
    const stop = new AbortController();
    const pagePicture = async () => {
      stop.abort();
      throw new DOMException("Aborted", "AbortError");
    };
    const deps = world.runDeps({ adapters: { picture: { pagePicture } } });
    const stopped = { ...ctx, signal: stop.signal, deps };
    await expect(makePart(stopped, page)).rejects.toThrow(JobEnded);
    await expect(makePart(stopped, page)).rejects.toThrow(JobEnded);
    expect(await callsOf(ctx)).toHaveLength(1);
    expect(world.waits).toEqual([]);
    expect(world.logs).toEqual([]);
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
