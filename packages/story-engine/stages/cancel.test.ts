import { randomUUID } from "node:crypto";
import type { JobKind } from "@swistory/shared/db/values";
import type { Book } from "../contract";
import { getBook } from "../store";
import { cancelMaking } from "./cancel";
import { bookJobs, claimJob, readJob } from "./job";
import type { Progress } from "./progress";
import { startBook } from "./start";
import { addJob, draftBook, openWorld, wholeBook } from "./testing";

const world = openWorld();
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });

/** A book whose job a run has claimed. */
async function making(progress: Partial<Progress> = {}) {
  const book = await wholeBook(world, { state: "making" });
  const { id } = await addJob(world, book, { kind: "book", progress });
  await claimJob(world.deps, { jobId: id, runId: "run-7", resumes: 0 });
  return { book, jobId: id };
}

describe("a cancel", () => {
  it("before the first picture gives the credits back and stops the run", async () => {
    const chargedJobId = randomUUID();
    const { book, jobId } = await making({ chargedJobId });
    expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: true });
    expect(await readJob(world.db, jobId)).toMatchObject({ state: "cancelled" });
    expect((await getBook(world.db, book.id))!.state).toBe("failed");
    expect(world.credits.calls).toEqual([{ type: "refund", chargedJobId }]);
    expect(world.runs.cancelled).toEqual(["run-7"]);
  });

  it("after the first picture gives nothing back", async () => {
    const { book } = await making({ chargedJobId: randomUUID(), picturesStarted: true });
    expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: false });
    expect(world.credits.calls).toEqual([]);
    expect(world.runs.cancelled).toEqual(["run-7"]);
  });

  it("holds even when the run cannot be reached or runs are switched off", async () => {
    const first = await making();
    world.runs.down = true;
    expect(await cancelMaking(world.deps, asked(first.book))).toMatchObject({ ok: true });
    expect(world.logs).toEqual([{ event: "cancel_failed", jobId: first.jobId, runId: "run-7", code: "Error" }]);

    const second = await making();
    expect(await cancelMaking({ ...world.deps, runs: null }, asked(second.book))).toMatchObject({ ok: true });
    expect(await readJob(world.db, second.jobId)).toMatchObject({ state: "cancelled" });
  });

  it("while the run is being started stops that run too", async () => {
    const book = await draftBook(world);
    const start = async (input: Parameters<typeof world.runs.start>[0]) => {
      expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: true });
      expect(world.runs.cancelled).toEqual([]);
      return world.runs.start(input);
    };
    const started = await startBook({ ...world.deps, runs: { ...world.runs, start } }, asked(book));
    expect(started.ok).toBe(true);
    expect(world.runs.cancelled).toEqual(["run-1"]);
    expect(await bookJobs(world.db, book.id)).toMatchObject([{ state: "cancelled", runId: null }]);
    expect(world.logs).toEqual([]);
  });

  it("works on a job that has no run yet", async () => {
    world.runs.down = true;
    const book = await draftBook(world);
    await startBook(world.deps, asked(book));
    expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: true });
    expect((await getBook(world.db, book.id))!.state).toBe("failed");
  });

  it.each([
    ["characters", {}],
    ["book", { mode: "missing_pictures" }],
  ] as [JobKind, Partial<Progress>][])("stops a %s job %o and leaves the book's state", async (kind, progress) => {
    const book = await wholeBook(world);
    // A newer single part does not hide it, and is not stopped.
    const job = await addJob(world, book, { kind, progress });
    const part = await addJob(world, book, { kind: "narration" });
    expect(await cancelMaking(world.deps, asked(book))).toMatchObject({ ok: true });
    expect(await readJob(world.db, job.id)).toMatchObject({ state: "cancelled" });
    expect(await readJob(world.db, part.id)).toMatchObject({ state: "queued" });
    expect((await getBook(world.db, book.id))!.state).toBe("in_review");
  });
});

describe("there is nothing to cancel", () => {
  it.each(["page_picture", "cover", "page_words", "narration"] as const)("in a %s job", async (kind) => {
    const book = await wholeBook(world);
    const { id } = await addJob(world, book, { kind });
    expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: false, reason: "nothing_open" });
    expect(await readJob(world.db, id)).toMatchObject({ state: "queued" });
  });

  it("once the job has ended", async () => {
    const { book } = await making();
    await cancelMaking(world.deps, asked(book));
    expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: false, reason: "nothing_open" });
  });

  it("in a book that is not there or is another's", async () => {
    const { book, jobId } = await making();
    const notFound = { ok: false, reason: "not_found" };
    expect(await cancelMaking(world.deps, { ...asked(book), accountId: randomUUID() })).toEqual(notFound);
    expect(await cancelMaking(world.deps, { ...asked(book), bookId: "no-id" })).toEqual(notFound);
    expect(await readJob(world.db, jobId)).toMatchObject({ state: "running" });
  });
});
