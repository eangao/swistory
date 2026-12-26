import { accounts } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { Book, BookChoices } from "../contract";
import { setBookState } from "../store";
import { cancelMaking } from "./cancel";
import {
  continueCharacters,
  startBook,
  startCharacters,
  startMissingPictures,
  startPagePicture,
  type Started,
} from "./start";
import { addJob, draftBook, jobIdOf, openWorld, rowsOf, wholeBook } from "./testing";
import type { FakeProviders } from "./testing-fakes";
import { asked, brief, chargedFor, filmed, look } from "./testing-read";

// What the making screen reads of a job that was stopped or failed, and of what follows it.

const world = openWorld();
const waiting = Array<string>(6).fill("waiting");

/** Starts a job and runs it to its end, or until it is cancelled when a part is asked for. */
async function run(book: Book, started: Promise<Started>, fails: FakeProviders["fails"] = {}, cancelAt?: string) {
  const jobId = await jobIdOf(started);
  const film = await filmed(world, book, jobId, fails, async (part) => {
    if (part === cancelAt) await cancelMaking(world.deps, asked(book));
  });
  return { jobId, ...film };
}
async function made(fails?: FakeProviders["fails"], cancelAt?: string, choices?: Partial<BookChoices>) {
  const book = await draftBook(world, choices);
  return { book, ...(await run(book, startBook(world.deps, asked(book)), fails, cancelAt)) };
}

/** Does what `next` says, and holds the start to it: the same action at the same price. */
async function follow(book: Book, start: (deps: typeof world.deps, book: ReturnType<typeof asked>) => Promise<Started>) {
  const { next } = await look(world, book);
  const jobId = await jobIdOf(start(world.deps, asked(book)));
  expect(await chargedFor(world, jobId)).toEqual(next!.priceCode ? [next!.priceCode] : []);
  const { progress } = (await rowsOf(world, jobId)).job;
  expect(progress.mode === "missing_pictures").toBe(next!.action === "missing_pictures");
  expect(progress.picturesStarted).toBe(next!.action === "carry_on");
  return jobId;
}

describe("a whole book", () => {
  it("cancelled before its pictures is tried again at its price", async () => {
    const { book, after } = await made({}, "check");
    expect(after).toMatchObject({ status: "stopped", failureCode: null, next: { action: "try_again", priceCode: "cost:book:6" } });
    expect(brief(after)).toMatchObject({ characters: "waiting 0/2", pictures: "waiting 0/7", pages: waiting });
    await follow(book, startBook);
  });

  it("cancelled after them is carried on for free, and shows what was already there", async () => {
    const { book, after } = await made({}, "page 4");
    expect(after).toMatchObject({ status: "stopped", next: { action: "carry_on", priceCode: null } });
    expect(brief(after)).toMatchObject({ story: "done 1/1", characters: "done 2/2", voice: "waiting 0/6", cover: "ready" });
    expect(after.steps.pictures).toMatchObject({ state: "done_with_gaps" });
    expect(after.pages.map((page) => page.state)).not.toContain("drawing");

    await follow(book, startBook);
    const queued = await look(world, book);
    expect(queued).toMatchObject({ status: "making", next: null, steps: { ...after.steps, pictures: { state: "making" } } });
    expect(queued.pages).toEqual(after.pages);
  });

  it("that failed gives its code, and is tried again at its price", async () => {
    const { book, after } = await made({ page: "provider_refused" });
    expect(after).toMatchObject({
      status: "failed",
      failureCode: "provider_refused",
      next: { action: "try_again", priceCode: "cost:book:6" },
    });
    expect(brief(after)).toMatchObject({ pictures: "done_with_gaps 1/7", pages: Array(6).fill("failed") });
    await follow(book, startBook);
    // The new job has not come to them yet.
    expect(brief(await look(world, book))).toMatchObject({ pictures: "making 1/7", cover: "ready", pages: waiting });
  });

  it("whose passage is not there has nothing next", async () => {
    const { book, after } = await made({}, undefined, { scriptureRef: "Luke 99:1-2" });
    expect(after).toMatchObject({ status: "failed", failureCode: "passage_missing", next: null });
    expect(brief(after)).toMatchObject({ story: "done_with_gaps 0/1", pictures: "waiting 0/7", pages: waiting });
    expect(await startBook(world.deps, asked(book))).toEqual({ ok: false, reason: "wrong_state" });
  });

  it("with every part there is free, until the account's voice is another", async () => {
    const book = await wholeBook(world, { state: "making" });
    await addJob(world, book, { kind: "book", state: "failed", failureCode: "run_lost" });
    await setBookState(world.db, book.id, "failed");
    const next = async () => (await look(world, book)).next;
    expect(await next()).toEqual({ action: "try_again", priceCode: null });

    await world.db.update(accounts).set({ settings: { voiceId: "other" } }).where(eq(accounts.id, world.accountId));
    expect(await next()).toEqual({ action: "try_again", priceCode: "cost:book:6" });
    await follow(book, startBook);
  });

  it("shows nothing of the old story while a new one is to be written, also when that is cancelled", async () => {
    const { book } = await made({ "character 2": "unsafe" });
    const nothing = { characters: "waiting 0/0", pictures: "waiting 0/7", voice: "waiting 0/6", cover: "waiting", pages: waiting };
    const again = await run(book, startBook(world.deps, asked(book)), {}, "story");
    expect(brief(again.at("story"))).toEqual({ story: "making 0/1", ...nothing });
    expect(brief(again.after)).toEqual({ story: "waiting 0/1", ...nothing });
    expect(again.after.next).toEqual({ action: "try_again", priceCode: "cost:book:6" });

    // An old story with all its pictures, by a job whose new one is not saved.
    const whole = await wholeBook(world);
    const parts = [
      { kind: "story", number: null, state: "making", code: null },
      { kind: "check", number: null, state: "waiting", code: null },
    ] as const;
    await addJob(world, whole, { kind: "book", state: "running", progress: { parts: [...parts] } });
    const view = await look(world, whole);
    expect(brief(view)).toEqual({ story: "making 0/1", ...nothing });
    expect([view.cover, ...view.pages].map((each) => each.picture)).toEqual(Array(7).fill(null));
  });
});

describe("missing pictures", () => {
  it("are next when one page could not be made, and only their step is shown", async () => {
    const { book, after } = await made({ "page 2": "unsafe" });
    expect(after).toMatchObject({ status: "done", next: { action: "missing_pictures", priceCode: null } });

    await follow(book, startMissingPictures);
    const queued = await look(world, book);
    expect(queued).toMatchObject({ kind: "book", mode: "missing_pictures", status: "making", next: null });
    const others = { story: null, characters: null, voice: null, cover: "ready" };
    expect(brief(queued)).toEqual({
      ...others,
      pictures: "making 6/7",
      pages: ["ready", "waiting", "ready", "ready", "ready", "ready"],
    });

    const { at, after: done } = await filmed(world, book, queued.jobId);
    expect(at("page 2").pages[1]!.state).toBe("drawing");
    expect(brief(done)).toMatchObject({ ...others, pictures: "done 7/7" });
    expect(done).toMatchObject({ status: "done", next: null });
  });

  it("are next again when they could not be made once more", async () => {
    const { book } = await made({ "page 2": "unsafe" });
    const { after } = await run(book, startMissingPictures(world.deps, asked(book)), { "page 2": "unsafe" });
    expect(after).toMatchObject({ status: "failed", failureCode: "picture_blocked" });
    expect(brief(after)).toMatchObject({ pictures: "done_with_gaps 6/7" });
    await follow(book, startMissingPictures);
  });

  it("that were cancelled show what the book has, also after a later try of one page", async () => {
    const { book } = await made({ "page 2": "unsafe" });
    await jobIdOf(startMissingPictures(world.deps, asked(book)));
    expect((await look(world, book)).pages[1]!.state).toBe("waiting");
    expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: false });
    expect((await look(world, book)).pages[1]!.state).toBe("failed");

    const { after } = await run(book, startPagePicture(world.deps, { ...asked(book), pageNumber: 2 }), { page: "unsafe" });
    expect(after.pages[1]!.state).toBe("failed");
    expect(brief(after)).toMatchObject({ pictures: "done_with_gaps 6/7" });
  });
});

describe("a characters job", () => {
  const LOOK = { name: "The old shepherd", description: "A tall man with a grey beard and a blue coat." };
  async function redrawn(fails?: FakeProviders["fails"], cancelAt?: string) {
    const book = await wholeBook(world);
    const changes = [{ characterId: book.characters[0]!.id, ...LOOK }];
    return { book, ...(await run(book, startCharacters(world.deps, { ...asked(book), changes }), fails, cancelAt)) };
  }

  it("counts its own parts, and shows a picture as ready once it is drawn anew", async () => {
    const { book, at, after } = await redrawn({ "page 3": "provider_refused" });
    const others = { story: null, voice: null };
    expect(at("character 1")).toMatchObject({ kind: "characters", mode: "whole", status: "making", next: null });
    expect(brief(at("character 1"))).toEqual({
      ...others,
      characters: "making 0/1",
      pictures: "waiting 0/7",
      cover: "waiting",
      pages: waiting,
    });
    expect(at("cover").pages.map((page) => page.picture)).toEqual(Array(6).fill(null));
    expect(brief(at("page 1"))).toMatchObject({ characters: "done 1/1", pictures: "making 1/7", cover: "ready" });
    expect(at("page 1").cover.picture!.key).not.toBe(book.cover.art!.key);
    expect(brief(after)).toMatchObject({
      pictures: "done_with_gaps 6/7",
      pages: ["ready", "ready", "failed", "ready", "ready", "ready"],
    });
    // The old picture of page 3 is still there, so none is missing.
    expect(after).toMatchObject({ status: "done", next: null });
  });

  it("that failed is tried again at its price", async () => {
    const { book, after } = await redrawn({ character: "unsafe" });
    expect(after).toMatchObject({
      status: "failed",
      failureCode: "picture_blocked",
      next: { action: "try_again", priceCode: "cost:characters" },
    });
    expect(brief(after)).toMatchObject({ characters: "done_with_gaps 0/1", pictures: "waiting 0/7" });
    await follow(book, continueCharacters);
  });

  it("cancelled before its pictures is tried again, and after them carried on for free", async () => {
    const book = await wholeBook(world);
    await jobIdOf(startCharacters(world.deps, { ...asked(book), changes: [{ characterId: book.characters[0]!.id, ...LOOK }] }));
    expect((await look(world, book)).cancel).toEqual({ allowed: true, creditsBack: true });
    expect(await cancelMaking(world.deps, asked(book))).toEqual({ ok: true, creditsBack: true });
    expect((await look(world, book)).next).toEqual({ action: "try_again", priceCode: "cost:characters" });
    const again = await follow(book, continueCharacters);

    const { after } = await filmed(world, book, again, {}, async (part) => {
      if (part === "page 4") await cancelMaking(world.deps, asked(book));
    });
    expect(after).toMatchObject({ status: "stopped", next: { action: "carry_on", priceCode: null } });
    await follow(book, continueCharacters);
    const queued = await look(world, book);
    expect(queued.pages).toEqual(after.pages);
    expect(brief(queued)).toMatchObject({ characters: "done 1/1", cover: "ready" });
  });
});
