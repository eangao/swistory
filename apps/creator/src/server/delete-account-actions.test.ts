import { eq } from "drizzle-orm";
import { accounts, books, jobs, ledgerEntries } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { createMemoryStore, type FileStore } from "@swistory/shared/storage";
import { makeSampleBook } from "@swistory/story-engine/sample";
import type * as Store from "@swistory/story-engine/store";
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
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-swistory-path": "/settings" }) }));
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

  it("stops at a file it cannot remove, names the book in the log, and a second press finishes", async () => {
    let refused = false;
    onRemove = async (key) => {
      if (refused) return;
      refused = true;
      throw new Error(`No answer for ${key}`);
    };

    expect(await press()).toEqual({ status: "error", code: "failed" });

    const [left] = await booksOf(id);
    const goneId = bookIds.find((bookId) => bookId !== left!.id)!;
    expect(await booksOf(id)).toHaveLength(1);
    // The one refused is still there, and only the log says where.
    expect(filesOf(goneId)).toHaveLength(1);
    expect(log.mock.calls).toEqual([["A deleted book's files could not all be removed:", goneId]]);
    expect(calls.filter((call) => call !== "file")).toEqual([]);
    expect(await accountRows(id)).toHaveLength(1);

    expect(await redirectFrom(() => press())).toBe("/sign-in?notice=account_deleted");
    expect(await booksOf(id)).toEqual([]);
    expect(filesOf(left!.id)).toEqual([]);
    expect(await accountRows(id)).toEqual([]);
  });

  it("stops when a book's rows cannot be removed, with its id and a code in the log", async () => {
    storeFailure = new Error(`Failed query for ${EMAIL}`, { cause: Object.assign(new Error("x"), { code: "57014" }) });

    expect(await press()).toEqual({ status: "error", code: "failed" });

    expect(log.mock.calls).toEqual([["Deleting a book failed:", expect.any(String), "57014"]]);
    expect(bookIds).toContain(log.mock.calls[0]![1]);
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

  it("asks for consent first", async () => {
    const { accountId } = await newAccount(0, false);
    getClaims.mockResolvedValue({ sub: accountId, email: EMAIL, amr: signedInAgo(60) });
    calls.length = 0;

    expect(await redirectFrom(() => press())).toBe("/consent?next=%2Fsettings");
    expect(calls).toEqual([]);
  });
});

describe("signInAgain", () => {
  it("ends the session and comes back to Settings after sign in", async () => {
    expect(await redirectFrom(signInAgain)).toBe("/sign-in?next=/settings");
    expect(calls).toEqual(["endSession"]);
  });

  it("does nothing past the gate when there is no session", async () => {
    getClaims.mockResolvedValue(null);

    expect(await redirectFrom(signInAgain)).toBe("/sign-in?next=%2Fsettings");
    expect(calls).toEqual([]);
  });
});
