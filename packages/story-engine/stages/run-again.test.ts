import type { Book, Capability } from "../contract";
import { getBook } from "../store";
import type { RunDeps } from "./deps";
import { changeJob } from "./job";
import { runJob, RunError } from "./run";
import { startBook } from "./start";
import { draftBook, filesOf, jobIdOf, openWorld, rowsOf, runIt } from "./testing";
import { fakeProviders, gate, type FakeProviders } from "./testing-fakes";

// A job that is stopped in the middle, by a crash, a newer run, or a signal, and run again.

const world = openWorld();
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });
const start = (book: Book) => jobIdOf(startBook(world.deps, asked(book)));

const partsOf = async (jobId: string, state: string) =>
  (await rowsOf(world, jobId)).job.progress.parts
    .filter((part) => part.state === state)
    .map(({ kind, number }) => (number ? `${kind} ${number}` : kind));

/** The first one there never settles until it is told to stop. The others go on. */
const hangsAt = (name: string, reached: () => void): FakeProviders => {
  let isFirst = true;
  return fakeProviders({}, async (part, { signal }) => {
    if (part !== name || !isFirst) return;
    isFirst = false;
    await new Promise((resolve) => {
      signal!.addEventListener("abort", resolve);
      reached();
    });
    throw new Error("Aborted");
  });
};

async function expectFinished(book: Book, jobId: string) {
  const after = await read(book);
  expect(after.state).toBe("in_review");
  expect(after.pages.every((page) => page.pictureState === "ready" && page.narrations.length === 1)).toBe(true);
  expect(world.stored()).toEqual(filesOf(after));
  expect((await rowsOf(world, jobId)).job.state).toBe("done");
}

describe("a run that our own error stopped", () => {
  /** Throws once, when a capability is asked for the nth time. */
  function crashing(deps: RunDeps, capability: Capability, nth: number): RunDeps {
    let count = 0;
    const adapter: RunDeps["adapter"] = (wanted) => {
      if (wanted === capability && ++count === nth) throw new TypeError("Our own mistake");
      return deps.adapter(wanted);
    };
    return { ...deps, adapter };
  }

  it.each<[string, Capability, number, string[]]>([
    ["story", "story", 1, []],
    ["check", "faithfulness", 1, ["story"]],
    ["first character", "picture", 1, ["story", "check"]],
    ["second character", "picture", 2, ["story", "check", "character 1"]],
    ["cover", "picture", 3, ["story", "check", "character 1", "character 2"]],
    ["pages", "picture", 7, ["story", "check", "character 1", "character 2", "cover"]],
    ["voices", "voice", 4, ["story", "check", "character 1", "character 2", "cover", "page 1", "page 6"]],
  ])("at the %s is carried on by the next, which makes nothing again", async (_, capability, nth, atLeast) => {
    const book = await draftBook(world);
    const jobId = await start(book);
    const providers = fakeProviders();
    const crash = crashing(world.runDeps(providers), capability, nth);
    await expect(runJob(crash, { jobId, runId: "run-1", resumes: 0 })).rejects.toThrow(RunError);

    expect((await rowsOf(world, jobId)).job.state).toBe("running");
    const done = await partsOf(jobId, "done");
    expect(done).toEqual(expect.arrayContaining(atLeast));
    const before = providers.asked();
    // Trigger.dev tries again with the same run's id.
    expect(await runIt(world, jobId, providers)).toEqual({ result: "done" });
    for (const part of done) expect(providers.asked()[part], part).toBe(before[part]);
    expect(done.every((part) => before[part] === 1)).toBe(true);

    await expectFinished(book, jobId);
    const { stages } = await rowsOf(world, jobId);
    expect(stages.filter((stage) => stage.attempt === 2)).toHaveLength(1);
    expect(stages.find((stage) => stage.status !== "done")).toMatchObject({ status: "failed", failureCode: "run_lost" });
  });

  it("has stopped the other parts and waited for them, and says our own error, not theirs", async () => {
    const book = await draftBook(world);
    const jobId = await start(book);
    const isOut = gate();
    let isOver = false;
    const providers = fakeProviders({}, async (part, { signal }) => {
      if (part !== "page 2") return;
      isOut.open();
      await new Promise((resolve) => signal!.addEventListener("abort", resolve));
      await new Promise((resolve) => setTimeout(resolve, 30));
      isOver = true;
      throw new Error("Aborted");
    });
    const put: RunDeps["files"]["put"] = async (key, bytes, mimeType) => {
      if (!key.includes("/page-")) return world.files.put(key, bytes, mimeType);
      await isOut.opened;
      throw new RangeError("The store is down");
    };
    await expect(runIt(world, jobId, { ...providers, files: { put } })).rejects.toThrow(/^RangeError/);
    expect(isOver).toBe(true);
    expect(Object.keys(providers.asked()).filter((part) => /^page [456]/.test(part))).toEqual([]);
    expect(await partsOf(jobId, "failed")).toEqual([]);
    expect(world.logs).toEqual([{ event: "run_error", jobId, runId: "run-1", code: "RangeError" }]);
  });

  it("after a part that fails the job was marked, fails it and makes nothing more", async () => {
    const book = await draftBook(world);
    const jobId = await start(book);
    // The run is lost right after the mark, before the job could be ended.
    const providers = fakeProviders({ "character 1": "provider_refused" });
    const deps = world.runDeps(providers);
    const log: RunDeps["log"] = () => {
      throw new Error("Gone");
    };
    await expect(runJob({ ...deps, log }, { jobId, runId: "run-1", resumes: 0 })).rejects.toThrow();
    expect(await partsOf(jobId, "failed")).toEqual(["character 1"]);

    const calls = providers.calls.length;
    expect(await runIt(world, jobId, providers)).toEqual({ result: "failed" });
    expect(providers.calls).toHaveLength(calls);
    expect((await read(book)).state).toBe("failed");
    expect((await rowsOf(world, jobId)).job.failureCode).toBe("provider_refused");
  });
});

describe("two runs of one job", () => {
  it("the older one, let go after the newer has taken over, writes nothing and leaves no file", async () => {
    const book = await draftBook(world);
    const jobId = await start(book);
    const [stored, letGo] = [gate(), gate()];
    const put: RunDeps["files"]["put"] = async (key, bytes, mimeType) => {
      await world.files.put(key, bytes, mimeType);
      if (!key.includes("/page-1-")) return;
      stored.open();
      await letGo.opened;
    };
    const older = runIt(world, jobId, { files: { put } });
    await stored.opened;
    // As the sweeper does with a run it takes for dead.
    const giveOn = () =>
      changeJob(world.db, jobId, () => true, async (_tx, job) => void (job.progress.resumes += 1));
    await giveOn();
    expect(await runIt(world, jobId, { runId: "run-2", resumes: 1 })).toEqual({ result: "done" });
    const [after, rows] = [await read(book), await rowsOf(world, jobId)];

    letGo.open();
    expect(await older).toEqual({ result: "stopped" });
    expect(await read(book)).toEqual(after);
    expect(await rowsOf(world, jobId)).toEqual(rows);
    await expectFinished(book, jobId);
    // Woken once more, it does not take the job back.
    expect(await runIt(world, jobId)).toEqual({ result: "stopped" });
    expect(await rowsOf(world, jobId)).toEqual(rows);
  });
});

describe("a run told to stop", () => {
  it.each(["check", "character 1", "page 2", "voice 5"])("at %s leaves the job open for the next", async (name) => {
    const book = await draftBook(world);
    const jobId = await start(book);
    const stop = new AbortController();
    const providers = hangsAt(name, () => stop.abort());
    expect(await runIt(world, jobId, { ...providers, signal: stop.signal })).toEqual({ result: "stopped" });
    expect((await rowsOf(world, jobId)).job).toMatchObject({ state: "running", failureCode: null });
    expect(await partsOf(jobId, "failed")).toEqual([]);
    expect(world.logs).toEqual([]);
    expect(await runIt(world, jobId, { ...providers, runId: "run-2" })).toEqual({ result: "done" });
    await expectFinished(book, jobId);
  });

  it("does not hide our own error in another part", async () => {
    const jobId = await start(await draftBook(world));
    const stop = new AbortController();
    const put: RunDeps["files"]["put"] = async (key, bytes, mimeType) => {
      if (!key.includes("/page-1-")) return world.files.put(key, bytes, mimeType);
      stop.abort();
      // Long after the others have said that they were stopped.
      await new Promise((resolve) => setTimeout(resolve, 50));
      throw new RangeError("The store is down");
    };
    await expect(runIt(world, jobId, { files: { put }, signal: stop.signal })).rejects.toThrow(/^RangeError/);
  });

  it("between two parts opens nothing more", async () => {
    const book = await draftBook(world);
    const jobId = await start(book);
    const stop = new AbortController();
    const put: RunDeps["files"]["put"] = async (key, bytes, mimeType) => {
      await world.files.put(key, bytes, mimeType);
      if (key.includes("/cover-")) stop.abort();
    };
    const providers = fakeProviders();
    expect(await runIt(world, jobId, { ...providers, files: { put }, signal: stop.signal })).toEqual({ result: "stopped" });
    expect(await partsOf(jobId, "making")).toEqual([]);
    const { stages } = await rowsOf(world, jobId);
    expect(stages.map((stage) => stage.kind)).not.toContain("pictures");
  });
});

it("a job that is gone is stopped", async () => {
  expect(await runIt(world, crypto.randomUUID())).toEqual({ result: "stopped" });
});
