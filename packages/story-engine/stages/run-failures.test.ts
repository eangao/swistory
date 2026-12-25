import type { Book, BookChoices } from "../contract";
import { getBook } from "../store";
import { startBook, startMissingPictures } from "./start";
import { draftBook, filesOf, jobIdOf, openWorld, rowsOf, runIt } from "./testing";
import { fakeProviders, type FakeProviders } from "./testing-fakes";

// Makes several whole books, which runs past the default five seconds on a busy computer.
const WHOLE_BOOKS = { timeout: 30_000 };

// The design's table "When a part cannot be made", for a book job and a missing pictures job.

const world = openWorld();
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });

async function makeWith(fails: FakeProviders["fails"], choices: Partial<BookChoices> = {}) {
  const draft = await draftBook(world, choices);
  const jobId = await jobIdOf(startBook(world.deps, asked(draft)));
  const providers = fakeProviders(fails);
  const { result } = await runIt(world, jobId, providers);
  return { jobId, result, providers, book: await read(draft), ...(await rowsOf(world, jobId)) };
}
const statesOf = (book: Book) => book.pages.map((page) => page.pictureState);
const charge = (jobId: string) => ({ type: "charge", jobId, priceCode: "cost:book:6" });

type Row = {
  what: string;
  fails: FakeProviders["fails"];
  choices?: Partial<BookChoices>;
  code: string;
  message: string;
  lastAsked: string | undefined;
  stage: { kind: string; output: { made: number; failed: number; blocked: number } };
};
const FATAL: Row[] = [
  {
    what: "the story",
    fails: { story: "provider_refused" },
    code: "provider_refused",
    message: "story: story: provider_refused",
    lastAsked: "story",
    stage: { kind: "story", output: { made: 0, failed: 1, blocked: 0 } },
  },
  {
    what: "a story whose passage is not there",
    fails: {},
    choices: { scriptureRef: "Luke 99:1-2" },
    code: "passage_missing",
    message: "story: story: passage_missing",
    lastAsked: undefined,
    stage: { kind: "story", output: { made: 0, failed: 1, blocked: 0 } },
  },
  {
    what: "the check",
    fails: { check: "provider_unavailable" },
    code: "provider_down",
    message: "story: check: provider_down",
    lastAsked: "check",
    stage: { kind: "story", output: { made: 1, failed: 1, blocked: 0 } },
  },
  {
    what: "the first character",
    fails: { "character 1": "invalid_output" },
    code: "provider_problem",
    message: "characters: character 1: provider_problem",
    lastAsked: "character 1",
    stage: { kind: "characters", output: { made: 0, failed: 1, blocked: 0 } },
  },
  {
    what: "a later character, found unsafe",
    fails: { "character 2": "unsafe" },
    code: "picture_blocked",
    message: "characters: character 2: picture_blocked",
    lastAsked: "character 2",
    stage: { kind: "characters", output: { made: 1, failed: 0, blocked: 1 } },
  },
  {
    what: "every page",
    fails: { "page 1": "provider_timeout", page: "provider_refused" },
    code: "provider_problem",
    message: "pictures: page 1: provider_problem",
    lastAsked: "page 6",
    stage: { kind: "pictures", output: { made: 0, failed: 6, blocked: 0 } },
  },
];

describe("a book fails, and the credits come back, when it has no", () => {
  it.each(FATAL)("$what", async ({ fails, choices, code, message, lastAsked, stage }) => {
    const { jobId, result, providers, book, job, stages } = await makeWith(fails, choices);
    expect(result).toBe("failed");
    expect(book.state).toBe("failed");
    expect(job).toMatchObject({ state: "failed", failureCode: code, failureMessage: message });
    expect(stages.at(-1)).toMatchObject({ ...stage, status: "failed", failureCode: code });
    expect(providers.calls.at(-1)?.part).toBe(lastAsked);
    expect(world.credits.calls).toEqual([charge(jobId), { type: "refund", chargedJobId: jobId }]);
    expect(world.stored()).toEqual(filesOf(book));
  });
});

describe("a book goes on", () => {
  it("without its cover", async () => {
    const { jobId, result, book, job, stages } = await makeWith({ cover: "provider_refused" });
    expect(result).toBe("done");
    expect(job).toMatchObject({ state: "done", failureCode: null });
    expect(book).toMatchObject({ state: "in_review", cover: { artState: "failed", art: null } });
    expect(statesOf(book)).toEqual(Array(6).fill("ready"));
    expect(stages.find((stage) => stage.kind === "cover")).toMatchObject({
      status: "failed",
      failureCode: "provider_refused",
      output: { made: 0, failed: 1, blocked: 0 },
    });
    expect(world.credits.calls).toEqual([charge(jobId)]);
  });

  it("without some of its pages, which are marked", async () => {
    const { jobId, result, book, stages } = await makeWith({ "page 2": "provider_refused", "page 5": "unsafe" });
    expect(result).toBe("done");
    expect(book.state).toBe("in_review");
    expect(statesOf(book)).toEqual(["ready", "failed", "ready", "ready", "blocked", "ready"]);
    expect(book.pages.every((page) => page.narrations.length === 1)).toBe(true);
    const pictures = stages.find((stage) => stage.kind === "pictures");
    expect(pictures).toMatchObject({ status: "done", failureCode: null, output: { made: 4, failed: 1, blocked: 1 } });
    expect(world.stored()).toEqual(filesOf(book));
    expect(world.credits.calls).toEqual([charge(jobId)]);
  });

  it.each([
    ["some of its voices", { "voice 3": "provider_refused" }, 5, "done"],
    ["any voice", { voice: "provider_unavailable" }, 0, "failed"],
  ] as const)("without %s", async (_, fails, made, status) => {
    const { jobId, result, book, stages } = await makeWith(fails);
    expect(result).toBe("done");
    expect(book.state).toBe("in_review");
    expect(book.pages.filter((page) => page.narrations.length === 1)).toHaveLength(made);
    expect(stages.at(-1)).toMatchObject({ kind: "voice", status, output: { made, failed: 6 - made, blocked: 0 } });
    expect(world.credits.calls).toEqual([charge(jobId)]);
  });
});

describe("a missing pictures job", () => {
  async function missing(first: FakeProviders["fails"], then: FakeProviders["fails"]) {
    const { book } = await makeWith(first);
    world.credits.calls.length = 0;
    const jobId = await jobIdOf(startMissingPictures(world.deps, asked(book)));
    const providers = fakeProviders(then);
    const { result } = await runIt(world, jobId, providers);
    expect(world.credits.calls).toEqual([]);
    const after = await read(book);
    expect(after.state).toBe("in_review");
    return { result, book: after, asked: providers.asked(), ...(await rowsOf(world, jobId)) };
  }

  it("makes only what is missing", async () => {
    const { result, book, asked, stages } = await missing({ cover: "provider_refused", "page 3": "unsafe" }, {});
    expect(result).toBe("done");
    expect(asked).toEqual({ cover: 1, "page 3": 1 });
    expect(book.cover.artState).toBe("ready");
    expect(statesOf(book)).toEqual(Array(6).fill("ready"));
    expect(stages.map((stage) => stage.kind)).toEqual(["cover", "pictures"]);
  });

  it("fails when its only picture was the cover and that failed", async () => {
    const { result, book, job } = await missing({ cover: "provider_refused" }, { cover: "provider_unavailable" });
    expect(result).toBe("failed");
    expect(job).toMatchObject({ failureCode: "provider_down", failureMessage: "pictures: cover: provider_down" });
    expect(book.cover.artState).toBe("failed");
  });

  it("is done when one of its pictures was made, and fails when none was", WHOLE_BOOKS, async () => {
    const first = { cover: "provider_refused", "page 3": "unsafe" } as const;
    expect((await missing(first, { cover: "provider_refused" })).result).toBe("done");
    expect((await missing(first, { "page 3": "provider_refused" })).result).toBe("done");
    const { result, job } = await missing(first, first);
    expect(result).toBe("failed");
    expect(job.failureCode).toBe("provider_refused");
  });
});
