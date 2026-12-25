import { eq } from "drizzle-orm";
import { accounts, books, jobs, ledgerEntries, providerCalls } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { createMemoryStore, type FileStore } from "@swistory/shared/storage";
import { makeSampleBook } from "@swistory/story-engine/sample";
import type * as Store from "@swistory/story-engine/store";
import { listBooks } from "@swistory/story-engine/store";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { deleteAccount, signInAgain } from "./delete-account-actions";

const EMAIL = "parent@example.com";

const getClaims = vi.fn();
/** What was removed or ended, in order. */
const calls: string[] = [];
let adminSet: boolean;
let adminFailure: Error | undefined;
let storeFailure: Error | undefined;
let onRemove: (key: string) => Promise<void>;

const memory = createMemoryStore();
const kept = new Set<string>();
const files: FileStore = {
  ...memory,
  async put(key, bytes, mimeType) {
    await memory.put(key, bytes, mimeType);
    kept.add(key);
  },
  async remove(key) {
    await onRemove(key);
    await memory.remove(key);
    kept.delete(key);
    calls.push("file");
  },
};

vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/auth/admin", () => ({
  getAuthAdmin: () =>
    adminSet
      ? {
          deleteAccount: async (id: string) => {
            calls.push(`admin ${id}`);
            if (adminFailure) throw adminFailure;
            // What Supabase does: the account's row goes with the sign in record.
            await testDb().client.query("delete from auth.users where id = $1", [id]);
          },
        }
      : null,
}));
vi.mock("@swistory/shared/auth/end-session", () => ({ endSession: async () => void calls.push("endSession") }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("next/navigation", () => import("@/testing/navigation"));
let path: string;
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-swistory-path": path }) }));
vi.mock("./book-files", () => ({ bookFiles: () => files }));
vi.mock("@swistory/story-engine/store", async (original) => {
  const real = await original<typeof Store>();
  return {
    ...real,
    deleteBook: (...args: Parameters<typeof real.deleteBook>) =>
      storeFailure ? Promise.reject(storeFailure) : real.deleteBook(...args),
  };
});

openTestDb();

let id: string;
let bookIds: string[];
let log: ReturnType<typeof vi.spyOn>;

async function newAccount(bookCount: number, consent = true) {
  const { db, client } = testDb();
  const accountId = await addAuthUser(client);
  const agreed = {
    termsVersion: TERMS_VERSION,
    termsAcceptedAt: new Date(),
    privacyVersion: PRIVACY_VERSION,
    privacyAcceptedAt: new Date(),
  };
  await db.insert(accounts).values({ id: accountId, email: EMAIL, ...(consent && agreed) });
  const made: string[] = [];
  for (let count = 0; count < bookCount; count++) made.push((await makeSampleBook(db, files, accountId)).id);
  return { accountId, made };
}

const signedInAgo = (seconds: number) => [{ method: "otp", timestamp: Math.floor(Date.now() / 1000) - seconds }];
const signedIn = (seconds = 60) => getClaims.mockResolvedValue({ sub: id, email: EMAIL, amr: signedInAgo(seconds) });

const booksOf = (ownerId: string) => testDb().db.select().from(books).where(eq(books.ownerId, ownerId));
const accountRows = (accountId: string) => testDb().db.select().from(accounts).where(eq(accounts.id, accountId));
const filesOf = (bookId: string) => [...kept].filter((key) => key.startsWith(`books/${bookId}/`));
const press = (email = EMAIL) => deleteAccount({ email });

/** Nothing of the account is gone, and it is still signed in. */
async function expectAllThere() {
  expect(calls).toEqual([]);
  expect(await accountRows(id)).toHaveLength(1);
  expect(await booksOf(id)).toHaveLength(2);
  for (const bookId of bookIds) expect(filesOf(bookId).length).toBeGreaterThan(0);
}

beforeEach(async () => {
  path = "/settings";
  adminSet = true;
  adminFailure = storeFailure = undefined;
  onRemove = async () => {};
  log = vi.spyOn(console, "error").mockImplementation(() => {});
  ({ accountId: id, made: bookIds } = await newAccount(2));
  signedIn();
  calls.length = 0;
});
afterEach(() => log.mockRestore());

describe("deleteAccount refuses, and removes nothing,", () => {
  it.each(["", "other@example.com", "parent@example.co"])("an email that is not the account's (%j)", async (email) => {
    expect(await press(email)).toEqual({ status: "error", code: "email_mismatch" });
    await expectAllThere();
  });

  it.each([undefined, null, {}, { email: 5 }])("input that is no email (%j)", async (input) => {
    expect(await deleteAccount(input as unknown as { email: string })).toEqual({ status: "error", code: "email_mismatch" });
    await expectAllThere();
  });

  it("a sign in that is not recent", async () => {
    signedIn(16 * 60);

    expect(await press()).toEqual({ status: "error", code: "sign_in_again" });
    await expectAllThere();
  });

  it("when deleting is not switched on", async () => {
    adminSet = false;

    expect(await press()).toEqual({ status: "error", code: "not_switched_on" });
    await expectAllThere();
  });

  it("while a book is being made", async () => {
    await testDb().db.update(books).set({ state: "making" }).where(eq(books.id, bookIds[1]!));

    expect(await press()).toEqual({ status: "error", code: "still_making" });
    await expectAllThere();
  });

  it.each(["queued", "running"] as const)("while a job is %s", async (state) => {
    await testDb().db.insert(jobs).values({ accountId: id, bookId: bookIds[0]!, kind: "page_picture", state });

    expect(await press()).toEqual({ status: "error", code: "still_making" });
    await expectAllThere();
  });

  it("when its books cannot be read, with a code in the log and nothing else", async () => {
    const failure = new Error(`Failed query for ${EMAIL}`, { cause: Object.assign(new Error("x"), { code: "57014" }) });
    const { db } = testDb();
    // The gate's own read comes first.
    const select = db.select.bind(db);
    const spy = vi.spyOn(db, "select").mockImplementationOnce(select as never).mockImplementationOnce(() => {
      throw failure;
    });

    expect(await press()).toEqual({ status: "error", code: "failed" });
    spy.mockRestore();
    expect(log.mock.calls).toEqual([["Deleting an account failed:", "57014"]]);
    await expectAllThere();
  });

  it("a press with no session, which goes to sign in and back", async () => {
    getClaims.mockResolvedValue(null);

    expect(await redirectFrom(() => press())).toBe("/sign-in?next=%2Fsettings");
    await expectAllThere();
  });
});

it("checks in order: the email, the sign in, the switch, then what is being made", async () => {
  await testDb().db.update(books).set({ state: "making" }).where(eq(books.id, bookIds[0]!));
  adminSet = false;
  signedIn(16 * 60);

  expect(await press("other@example.com")).toMatchObject({ code: "email_mismatch" });
  expect(await press()).toMatchObject({ code: "sign_in_again" });
  signedIn();
  expect(await press()).toMatchObject({ code: "not_switched_on" });
  adminSet = true;
  expect(await press()).toMatchObject({ code: "still_making" });
  await expectAllThere();
});

describe("deleteAccount", () => {
  it("removes every book and file, then the account, then the session, and says so at sign in", async () => {
    const { db } = testDb();
    await db.insert(jobs).values({ accountId: id, bookId: bookIds[0]!, kind: "book", state: "done" });
    const [paid] = await db
      .insert(ledgerEntries)
      .values({ accountId: id, bookId: bookIds[0]!, creditKind: "picture", kind: "free", delta: 1, balanceAfter: 1 })
      .returning();
    const other = await newAccount(1);
    calls.length = 0;

    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");

    expect(await booksOf(id)).toEqual([]);
    expect(await accountRows(id)).toEqual([]);
    for (const bookId of bookIds) expect(filesOf(bookId)).toEqual([]);
    expect(calls.filter((call) => call !== "file")).toEqual([`admin ${id}`, "endSession"]);
    expect(calls.lastIndexOf("file")).toBeLessThan(calls.indexOf(`admin ${id}`));

    // The money history stays, with nobody's name on it.
    expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.id, paid!.id))).toMatchObject([
      { accountId: null, bookId: null, delta: 1 },
    ]);

    expect(await booksOf(other.accountId)).toHaveLength(1);
    expect(await accountRows(other.accountId)).toHaveLength(1);
    expect(filesOf(other.made[0]!).length).toBeGreaterThan(0);
    expect(log).not.toHaveBeenCalled();
  });

  it("is not held up by something being made for another account", async () => {
    const other = await newAccount(1);
    await testDb().db.insert(jobs).values({ accountId: other.accountId, bookId: other.made[0]!, kind: "book", state: "running" });

    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");
  });

  it("takes the email in any case and with spaces around it", async () => {
    expect(await redirectFrom(() => press("  Parent@Example.COM "))).toBe("/sign-in?notice=account_deleted");
  });

  it.each([1, 2])("finishes in the same run when removing a file fails %i times", async (times) => {
    const tries = new Map<string, number>();
    const [stubborn] = filesOf(bookIds[0]!);
    onRemove = async (key) => {
      tries.set(key, (tries.get(key) ?? 0) + 1);
      if (key === stubborn && tries.get(key)! <= times) throw new Error("No answer");
    };

    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");

    expect(tries.get(stubborn!)).toBe(times + 1);
    for (const bookId of bookIds) expect(filesOf(bookId)).toEqual([]);
    expect(log).not.toHaveBeenCalled();
  });

  it("stops at files it cannot remove, and logs which; a second press deletes the account but not those files", async () => {
    // The book deleted first is the one listed first: the last changed.
    const [first] = await listBooks(testDb().db, id);
    const stubborn = filesOf(first!.id).slice(0, 2);
    onRemove = async (key) => {
      if (stubborn.includes(key)) throw Object.assign(new Error(`No answer for ${EMAIL}`), { name: "AccessDenied" });
    };

    expect(await press()).toEqual({ status: "error", code: "failed" });

    expect(log).toHaveBeenCalledOnce();
    const [message, keys, reason] = log.mock.calls[0]!;
    expect([message, reason]).toEqual(["Files of a deleted book could not be removed:", "AccessDenied"]);
    expect([...(keys as string[])].sort()).toEqual([...stubborn].sort());
    expect((await booksOf(id)).map((book) => book.id)).toEqual(bookIds.filter((bookId) => bookId !== first!.id));
    expect(calls.filter((call) => call !== "file")).toEqual([]);
    expect(await accountRows(id)).toHaveLength(1);

    onRemove = async () => {};
    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");
    expect(await booksOf(id)).toEqual([]);
    expect(await accountRows(id)).toEqual([]);
    // STILL THERE, though the second press succeeded: no row names them, so only the log can.
    expect([...filesOf(first!.id)].sort()).toEqual([...stubborn].sort());
  });

  it("stops when a book's rows cannot be removed, with its id and a code in the log", async () => {
    storeFailure = new Error(`Failed query for ${EMAIL}`, { cause: Object.assign(new Error("x"), { code: "57014" }) });

    expect(await press()).toEqual({ status: "error", code: "failed" });

    expect(log.mock.calls).toEqual([["Deleting a book failed:", expect.any(String), "57014"]]);
    expect(bookIds).toContain(log.mock.calls[0]![1]);
    await expectAllThere();
  });

  it("does not call a book gone when the database refused the connection", async () => {
    // Node's own error for a refused connection is an AggregateError, as a file failure's is.
    storeFailure = Object.assign(new AggregateError([new Error("::1"), new Error("127.0.0.1")]), { code: "ECONNREFUSED" });

    expect(await press()).toEqual({ status: "error", code: "failed" });

    expect(log.mock.calls).toEqual([["Deleting a book failed:", expect.any(String), "ECONNREFUSED"]]);
    await expectAllThere();
  });

  it("carries on past a book that somebody deleted in between", async () => {
    let first = true;
    onRemove = async (key) => {
      if (!first) return;
      first = false;
      const other = bookIds.find((bookId) => !key.startsWith(`books/${bookId}/`))!;
      await testDb().db.delete(books).where(eq(books.id, other));
    };

    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");
    expect(log).not.toHaveBeenCalled();
    expect(await accountRows(id)).toEqual([]);
  });

  /** Runs `work` in another tab, while the first file is being removed. */
  function meanwhile(work: () => Promise<unknown>) {
    let started = false;
    onRemove = async () => {
      if (started) return;
      started = true;
      await work();
    };
  }

  it("deletes a book that appeared in between, with its files", async () => {
    let late = "";
    meanwhile(async () => (late = (await makeSampleBook(testDb().db, files, id)).id));

    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");

    expect(late).not.toBe("");
    expect(filesOf(late)).toEqual([]);
    expect(await booksOf(id)).toEqual([]);
    expect(calls.lastIndexOf("file")).toBeLessThan(calls.indexOf(`admin ${id}`));
  });

  it.each(["making", "queued", "running"] as const)("stops when something %s appeared in between", async (state) => {
    const { db } = testDb();
    let late = "";
    meanwhile(async () => {
      late = (await makeSampleBook(db, files, id)).id;
      if (state === "making") await db.update(books).set({ state }).where(eq(books.id, late));
      else await db.insert(jobs).values({ accountId: id, bookId: late, kind: "page_picture", state });
    });

    expect(await press()).toEqual({ status: "error", code: "still_making" });

    expect((await booksOf(id)).map((book) => book.id)).toEqual([late]);
    expect(filesOf(late).length).toBeGreaterThan(0);
    expect(await accountRows(id)).toHaveLength(1);
    expect(calls.filter((call) => call !== "file")).toEqual([]);
  });

  it("gives up when books keep appearing, and keeps the account", async () => {
    const seen = new Set<string>();
    onRemove = async (key) => {
      const bookId = key.split("/")[1]!;
      if (seen.has(bookId)) return;
      seen.add(bookId);
      await makeSampleBook(testDb().db, files, id);
    };

    expect(await press()).toEqual({ status: "error", code: "failed" });

    expect(await accountRows(id)).toHaveLength(1);
    expect((await booksOf(id)).length).toBeGreaterThan(0);
    expect(calls.filter((call) => call !== "file")).toEqual([]);
    expect(log.mock.calls).toEqual([["Deleting an account stopped: new books keep appearing"]]);

    onRemove = async () => {};
    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");
  });

  it("keeps the session when the sign in record cannot be removed, and a second press finishes", async () => {
    adminFailure = new Error("Deleting the sign in record failed: unexpected_failure");

    expect(await press()).toEqual({ status: "error", code: "failed" });

    expect(calls).toContain(`admin ${id}`);
    expect(calls).not.toContain("endSession");
    expect(await accountRows(id)).toHaveLength(1);
    expect(log.mock.calls).toEqual([
      ["Deleting an account failed", { code: "unknown", message: "Deleting the sign in record failed: unexpected_failure" }],
    ]);

    adminFailure = undefined;
    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");
  });

  it("empties what was typed and made from the calls to a provider, and keeps their cost", async () => {
    const { db } = testDb();
    const [job] = await db.insert(jobs).values({ accountId: id, bookId: bookIds[1]!, kind: "book", state: "done" }).returning();
    const other = await newAccount(1);
    const call = {
      capability: "story_plan" as const,
      provider: "mock",
      model: "sample",
      inputHash: "hash",
      status: "done" as const,
      costUsd: 0.5,
      request: { idea: "A story about Ana" },
      response: { title: "Ana" },
      errorCode: "bad_answer",
      errorMessage: "Ana is no answer",
    };
    // A call may name its account, only its book, or only its job.
    const mine = await db
      .insert(providerCalls)
      .values([{ ...call, accountId: id }, { ...call, bookId: bookIds[0]! }, { ...call, jobId: job!.id }])
      .returning({ id: providerCalls.id });
    const [theirs] = await db.insert(providerCalls).values({ ...call, accountId: other.accountId }).returning();

    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");

    const rows = await db.select().from(providerCalls);
    for (const { id: callId } of mine) {
      expect(rows.find((row) => row.id === callId)).toMatchObject({
        accountId: null,
        request: null,
        response: null,
        errorMessage: null,
        errorCode: "bad_answer",
        provider: "mock",
        costUsd: 0.5,
      });
    }
    expect(rows.find((row) => row.id === theirs!.id)).toMatchObject({ request: call.request, response: call.response });
  });

  it("keeps the account when that text cannot be emptied, with only a code in the log", async () => {
    const failure = new Error(`Failed query for ${EMAIL}`, { cause: Object.assign(new Error("x"), { code: "57014" }) });
    const spy = vi.spyOn(testDb().db, "update").mockImplementationOnce(() => {
      throw failure;
    });

    expect(await press()).toEqual({ status: "error", code: "failed" });
    spy.mockRestore();
    expect(log.mock.calls).toEqual([["Emptying an account's provider calls failed:", "57014"]]);
    await expectAllThere();
  });

  it("works for somebody who has not accepted the current terms", async () => {
    const { accountId } = await newAccount(0, false);
    getClaims.mockResolvedValue({ sub: accountId, email: EMAIL, amr: signedInAgo(60) });
    calls.length = 0;

    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");
    expect(await accountRows(accountId)).toEqual([]);
  });
});

describe("signInAgain", () => {
  it.each(["/settings", "/consent/delete"])("ends the session and comes back to %s after sign in", async (from) => {
    path = from;

    expect(await redirectFrom(signInAgain)).toBe(`/sign-in?next=${encodeURIComponent(from)}`);
    expect(calls).toEqual(["endSession"]);
  });

  it("does nothing past the gate when there is no session", async () => {
    getClaims.mockResolvedValue(null);

    expect(await redirectFrom(signInAgain)).toBe("/sign-in?next=%2Fsettings");
    expect(calls).toEqual([]);
  });
});
