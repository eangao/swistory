import { jobs } from "@swistory/shared/db/schema";
import type { Book } from "../contract";
import { getBook } from "../store";
import { cancelMaking } from "./cancel";
import type { RunDeps } from "./deps";
import { runJob, RunError } from "./run";
import { continueCharacters, startCharacters } from "./start";
import { filesOf, jobIdOf, openWorld, rowsOf, runIt, wholeBook } from "./testing";
import { fakeProviders, type FakeProviders } from "./testing-fakes";
import { ended, goneMidway, sweep } from "./testing-sweep";

// A characters job that is stopped halfway and taken up again.

const world = openWorld();
// The sweeper looks at every open job, also at one an earlier test left.
beforeEach(async () => {
  await world.db.delete(jobs);
});

const read = async (book: Book) => (await getBook(world.db, book.id))!;
const asked = (book: Book) => ({ accountId: world.accountId, bookId: book.id });

/** New looks for both. The second keeps its name, by which the fake providers know which one is drawn. */
const changesFor = ({ characters: [first, second] }: Book) => [
  { characterId: first!.id, name: "The old shepherd", description: "A tall man with a grey beard and a blue coat." },
  { characterId: second!.id, name: second!.name, description: "A small child in a red cloak." },
];

const donePartsOf = async (jobId: string) =>
  (await rowsOf(world, jobId)).job.progress.parts
    .filter((part) => part.state === "done")
    .map(({ kind, number }) => (number ? `${kind} ${number}` : kind));

async function redraw() {
  const old = await wholeBook(world, { state: "approved" });
  const changes = changesFor(old);
  const jobId = await jobIdOf(startCharacters(world.deps, { ...asked(old), changes }));
  return { old, changes, jobId };
}

const pictureKeys = ({ characters, cover, pages }: Book) =>
  [...characters.map((each) => each.reference), cover.art, ...pages.map((page) => page.picture)].map((file) => file!.key);

async function expectRedrawn(
  { old, changes }: Awaited<ReturnType<typeof redraw>>,
  jobId: string,
  done: string[],
  before: Record<string, number>,
  providers: FakeProviders,
) {
  expect(done.length).toBeGreaterThan(0);
  for (const part of done) expect(providers.asked()[part], part).toBe(before[part]);
  const book = await read(old);
  expect(book.characters.map(({ name, description }) => ({ name, description }))).toEqual(
    changes.map(({ name, description }) => ({ name, description })),
  );
  const oldKeys = pictureKeys(old);
  expect(pictureKeys(book).filter((key) => oldKeys.includes(key))).toEqual([]);
  expect(book.pages.every((page) => page.pictureState === "ready")).toBe(true);
  expect(world.stored()).toEqual(filesOf(book));
  expect((await rowsOf(world, jobId)).job.state).toBe("done");
}

it("a characters job whose run is lost halfway is finished by the next, which draws nothing again", async () => {
  const made = await redraw();
  const { jobId } = made;
  const providers = fakeProviders();
  const deps = goneMidway(world.runDeps(providers));
  await expect(runJob(deps, { jobId, runId: "run-1", resumes: 0 })).rejects.toThrow(RunError);
  const [done, before] = [await donePartsOf(jobId), providers.asked()];
  expect(done).toEqual(expect.arrayContaining(["character 1", "character 2", "cover"]));

  world.runs.looks.set("run-1", ended("lost"));
  expect(await sweep(world)).toEqual({ looked: 1, restarted: 1, failed: 0 });
  expect(await runIt(world, jobId, { ...providers, runId: "run-2", resumes: 1 })).toEqual({ result: "done" });
  await expectRedrawn(made, jobId, done, before, providers);
});

it("a characters job cancelled halfway is carried on, which draws nothing again", async () => {
  const made = await redraw();
  let answer: Awaited<ReturnType<typeof cancelMaking>> | null = null;
  const providers = fakeProviders({}, async (part) => {
    if (part === "page 4") answer ??= await cancelMaking(world.deps, asked(made.old));
  });
  expect(await runIt(world, made.jobId, providers)).toEqual({ result: "stopped" });
  expect(answer).toEqual({ ok: true, creditsBack: false });
  const [done, before] = [await donePartsOf(made.jobId), providers.asked()];
  expect(done).toEqual(expect.arrayContaining(["character 1", "character 2", "cover"]));

  const next = await jobIdOf(continueCharacters(world.deps, asked(made.old)));
  expect(await runIt(world, next, providers)).toEqual({ result: "done" });
  await expectRedrawn(made, next, done, before, providers);
});
