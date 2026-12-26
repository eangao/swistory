import { jobs } from "@swistory/shared/db/schema";
import { inspect } from "node:util";
import { z } from "zod";
import type { Book } from "../contract";
import { getBook } from "../store";
import { RunError } from "./run";
import { startBook, startCharacters } from "./start";
import { draftBook, honestyChoices, jobIdOf, openWorld, rowsOf, runIt, wholeBook } from "./testing";
import { fakeProviders } from "./testing-fakes";

// What a run leaves behind, in its rows, its logs, and what it throws, says nothing of the book.

const world = openWorld();
const start = (book: Book) => jobIdOf(startBook(world.deps, { accountId: world.accountId, bookId: book.id }));

/** Everything the job's own rows and the logs say. */
async function saidBy(jobId: string) {
  const { job, stages } = await rowsOf(world, jobId);
  return JSON.stringify({ job, stages, logs: world.logs });
}

const ADDRESS = "https://example.com/page.png?sig=1";
const LINES = `Hannah broke the jar\n    at Hannah (${ADDRESS}:1:2)\n    at Hannah\nat ${ADDRESS}`;

describe("what a run throws", () => {
  async function thrownFor(fail: () => unknown) {
    const jobId = await start(await draftBook(world, honestyChoices));
    const first = await fail();
    const put = async () => {
      throw first;
    };
    const error: unknown = await runIt(world, jobId, { files: { put } }).then(
      () => null,
      (thrown: unknown) => thrown,
    );
    return { jobId, first, error: error as RunError };
  }
  const databaseError = () =>
    world.db.insert(jobs).values({ kind: `Hannah ${ADDRESS}` } as never).then(
      () => null,
      (error: unknown) => error,
    );
  /** Its stack was written with the first message and still holds it. */
  const changedTo = (message: string) => {
    const error = new Error(LINES);
    expect(error.stack).toContain("Hannah");
    return Object.assign(error, { message });
  };

  it.each<[string, string, () => unknown]>([
    ["an error with a cause", "TypeError 23505", () =>
      new TypeError(LINES, { cause: Object.assign(new Error(LINES), { code: "23505" }) })],
    ["an error of the database's", "DrizzleQueryError 23502", databaseError],
    ["an error of several lines", "RangeError RangeError", () => new RangeError(LINES)],
    ["an error whose message was changed", "Error Error", () => changedTo("Something else")],
    ["an error whose message was taken away", "Error Error", () => changedTo("")],
    ["a shape that did not parse", "ZodError ZodError", () => z.string().refine(() => false, LINES).safeParse("").error],
    ["no error at all", "unknown unknown", () => LINES],
  ])("for %s names its class and its code only", async (_, message, fail) => {
    const { jobId, first, error } = await thrownFor(fail);
    expect(inspect(first, { depth: 9 })).toContain("Hannah");
    expect(error).toBeInstanceOf(RunError);
    expect(error.message).toBe(message);
    expect(error.cause).toBeUndefined();
    for (const said of [inspect(error, { depth: 9, showHidden: true }), error.stack!, await saidBy(jobId)]) {
      expect(said).not.toContain("Hannah");
      expect(said).not.toContain("example.com");
    }
    expect(world.logs).toEqual([{ event: "run_error", jobId, runId: "run-1", code: message.split(" ")[1] }]);
  });

  it("keeps where the error came from", async () => {
    const { error } = await thrownFor(() => new RangeError(LINES));
    const [first, ...frames] = error.stack!.split("\n");
    expect(first).toBe("RunError: RangeError RangeError");
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.every((line) => /^\s+at /.test(line))).toBe(true);
    expect(frames[0]).toContain("run-private.test.ts");
  });
});

describe("the rows", () => {
  const wordsOf = (book: Book) => [
    book.title,
    book.idea,
    book.storyPlan,
    ...book.characters.flatMap(({ name, description }) => [name, description]),
    ...book.pages.flatMap((page) => [page.text, page.illustrationPrompt]),
    "http",
    "memory:",
    "Hannah",
  ];

  it.each([
    ["a whole book", {}],
    ["a book with failures", { "page 2": "provider_refused", cover: "unsafe", voice: "provider_unavailable" }],
    ["a failed book", { character: "provider_refused" }],
  ] as const)("of %s hold no word of it and no address", async (_, fails) => {
    const draft = await draftBook(world, honestyChoices);
    const jobId = await start(draft);
    await runIt(world, jobId, fakeProviders(fails));
    const said = await saidBy(jobId);
    const book = (await getBook(world.db, draft.id))!;
    expect(book.pages).toHaveLength(6);
    for (const words of wordsOf(book)) expect(said).not.toContain(words);
  });

  it("of a characters job hold the new name and look, in its progress only", async () => {
    const book = await wholeBook(world);
    const change = { characterId: book.characters[0]!.id, name: "Miriam", description: "A woman with a red scarf." };
    const jobId = await jobIdOf(
      startCharacters(world.deps, { accountId: world.accountId, bookId: book.id, changes: [change] }),
    );
    await runIt(world, jobId, fakeProviders({ "page 2": "provider_refused" }));
    const { job, stages } = await rowsOf(world, jobId);
    expect(job.progress.changes).toMatchObject([{ name: "Miriam" }]);
    const said = JSON.stringify({ job: { ...job, progress: { ...job.progress, changes: [] } }, stages, logs: world.logs });
    for (const words of [...wordsOf(book), "Miriam", change.description]) expect(said).not.toContain(words);
  });
});
