import * as schema from "@swistory/shared/db/schema";
import { drizzle } from "drizzle-orm/pglite";
import { endJob } from "./end";
import type { Run } from "./job";
import { startPagePicture } from "./start";
import { addJob, openWorld, wholeBook } from "./testing";

// The test database has one connection, so no test here can see two transactions wait for each other.
// What can be held is the lock that is asked for.

const world = openWorld();

/** The world's database, with every query on an account's row that takes a lock written down. */
function watched() {
  const locks: string[] = [];
  const logQuery = (query: string) => {
    const lock = /from "accounts" .*?( for .*)$/.exec(query);
    if (lock) locks.push(lock[1]!.trim());
  };
  const db = drizzle(world.test.client, { schema, casing: "snake_case", logger: { logQuery } });
  return { deps: { ...world.deps, db }, locks };
}

describe("the account is locked without stopping a run, which asks for a key share of it", () => {
  it("by a start", async () => {
    const book = await wholeBook(world);
    const { deps, locks } = watched();
    const asked = { accountId: world.accountId, bookId: book.id, pageNumber: 1 };
    expect(await startPagePicture(deps, asked)).toMatchObject({ ok: true });
    expect(locks).toEqual(["for no key update"]);
  });

  it("by an ending", async () => {
    const { id: jobId } = await addJob(world, await wholeBook(world), { kind: "cover" });
    const { deps, locks } = watched();
    const run: Run = { jobId, runId: "run-1", resumes: 0 };
    expect(await endJob(deps, jobId, { state: "done" }, run)).toMatchObject({ ended: true });
    expect(locks).toEqual(["for no key update"]);
  });
});
