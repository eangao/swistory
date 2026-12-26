import type { FileStore } from "@swistory/shared/storage";
import type { Book } from "../contract";
import { getMaking, type Making } from "./read";
import { rowsOf, runIt, type World } from "./testing";
import { fakeProviders, type FakeProviders } from "./testing-fakes";

// For tests only: what a test of the screens' reads needs on top of ./testing.

export const asked = (book: Book) => ({ accountId: book.ownerId, bookId: book.id });

/** What the making screen reads now, of a book that has a job. */
export async function look({ db, files }: Pick<World, "db" | "files">, book: Book): Promise<Making> {
  const making = await getMaking({ db, files }, asked(book));
  if (!making) throw new Error("The book has no job to read");
  return making;
}

/** The steps as `making 1/7`, and the state of each picture. */
export function brief({ steps, cover, pages }: Making) {
  const { story, characters, pictures, voice } = steps;
  const [s, c, p, v] = [story, characters, pictures, voice].map((step) => step && `${step.state} ${step.done}/${step.of}`);
  return { story: s, characters: c, pictures: p, voice: v, cover: cover.state, pages: pages.map((page) => page.state) };
}

/** Runs a job, and looks each time a part is asked for. `then` runs after the look. */
export async function filmed(
  world: World,
  book: Book,
  jobId: string,
  fails: FakeProviders["fails"] = {},
  then: (part: string) => Promise<unknown> = async () => {},
) {
  const seen: { part: string; making: Making }[] = [];
  const providers = fakeProviders(fails, async (part) => {
    seen.push({ part, making: await look(world, book) });
    await then(part);
  });
  const { result } = await runIt(world, jobId, providers);
  /** The look taken when a part was first asked for. */
  const at = (part: string) => {
    const found = seen.find((each) => each.part === part);
    if (!found) throw new Error(`${part} was never asked for`);
    return found.making;
  };
  return { result, seen, at, after: await look(world, book) };
}

/** A file store that writes down which addresses it was asked for. */
export function watchedAddresses(files: FileStore): { files: FileStore; asked: { key: string; seconds: number }[] } {
  const asked: { key: string; seconds: number }[] = [];
  const urlFor: FileStore["urlFor"] = (key, options) => {
    asked.push({ key, seconds: options.expiresInSeconds });
    return files.urlFor(key, options);
  };
  return { files: { ...files, urlFor }, asked };
}

/** The prices charged for one job. */
export async function chargedFor(world: World, jobId: string) {
  const { job } = await rowsOf(world, jobId);
  return world.credits.calls.flatMap((call) => (call.type === "charge" && call.jobId === job.id ? [call.priceCode] : []));
}
