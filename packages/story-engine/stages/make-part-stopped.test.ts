import { jobs, providerCalls } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { Book } from "../contract";
import { ProviderError, resolveProvider } from "../providers";
import { deleteBook, getBook } from "../store";
import type { PartContext } from "./call";
import { endJob } from "./end";
import { JobEnded, readJob } from "./job";
import { makePart } from "./make-part";
import { newPart, type Part } from "./progress";
import { openWorld, startedRun, wholeBook, writtenBook } from "./testing";
import type { Overrides } from "./testing-fakes";

// A part that is cut short: by another run, a cancel, a signal, or the database.

const world = openWorld();
const picture = resolveProvider("picture", {});
const voice = resolveProvider("voice", {});
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const outage = () => new ProviderError("provider_unavailable", "The provider is out");
const page = newPart("page", 1);
const reading = newPart("voice", 1);

const start = (book: Book, part: Part) => startedRun(world, book, { kind: "book", progress: { parts: [part] } });
const progressOf = async ({ run }: PartContext) => (await readJob(world.db, run.jobId))!.progress;
const callsOf = ({ run }: PartContext) =>
  world.db.select().from(providerCalls).where(eq(providerCalls.jobId, run.jobId));
const giveAway = ({ run }: PartContext) => world.db.update(jobs).set({ runId: "run-2" }).where(eq(jobs.id, run.jobId));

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

describe("a save that did not go well", () => {
  /** The database, with the connection dropping in the save that follows a file being stored. */
  async function savedWith(book: Book, drop: "after the commit" | "before the commit", readsAfter = true) {
    const ctx = await start(book, reading);
    const dropped = new Error("The connection dropped");
    const puts: string[] = [];
    let isDown = false;
    const db = new Proxy(world.db, {
      get(target, name) {
        if (name === "transaction" && puts.length > 0 && !isDown) {
          return async (work: Parameters<typeof target.transaction>[0]) => {
            isDown = true;
            await target.transaction(async (tx) => {
              await work(tx);
              if (drop === "before the commit") throw dropped;
            });
            throw dropped;
          };
        }
        if (isDown && !readsAfter) throw new Error("Still down");
        const value: unknown = Reflect.get(target, name);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const files: Overrides["files"] = {
      put: async (key, bytes, mimeType) => {
        puts.push(key);
        await world.files.put(key, bytes, mimeType);
      },
    };
    await expect(makePart({ ...ctx, deps: { ...world.runDeps({ files }), db } }, reading)).rejects.toBe(dropped);
    return { ctx, file: await world.files.get(puts[0]!), key: puts[0]! };
  }

  it("keeps the file when it was committed all the same", async () => {
    const book = await writtenBook(world);
    const { ctx, file, key } = await savedWith(book, "after the commit");
    expect((await progressOf(ctx)).parts[0]!.state).toBe("done");
    expect((await read(book)).pages[0]!.narrations[0]!.audio.key).toBe(key);
    expect(file).not.toBeNull();
  });

  it("removes the file when it was rolled back, and leaves the old one", async () => {
    const book = await wholeBook(world);
    const { ctx, file } = await savedWith(book, "before the commit");
    expect((await progressOf(ctx)).parts[0]!.state).toBe("making");
    expect(file).toBeNull();
    expect(await read(book)).toEqual(book);
    expect(await world.files.get(book.pages[0]!.narrations[0]!.audio.key)).not.toBeNull();
  });

  it("keeps the file when nobody can say which", async () => {
    const { file } = await savedWith(await writtenBook(world), "after the commit", false);
    expect(file).not.toBeNull();
  });

  it("leaves the old file and the book as they were when it is refused", async () => {
    const book = await wholeBook(world, { state: "approved" });
    const ctx = await start(book, page);
    const files: Overrides["files"] = {
      put: async (key, bytes, mimeType) => {
        await world.files.put(key, bytes, mimeType);
        await giveAway(ctx);
      },
    };
    await expect(makePart({ ...ctx, deps: world.runDeps({ files }) }, page)).rejects.toThrow(JobEnded);
    expect(await read(book)).toEqual(book);
    expect(await world.files.get(book.pages[0]!.picture!.key)).not.toBeNull();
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
