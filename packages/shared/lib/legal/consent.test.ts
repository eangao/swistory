import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { accounts, consentEvents } from "../db/schema";
import { addAuthUser, createTestDb, type TestDb } from "../db/testing";
import {
  needsConsent,
  outstandingConsent,
  PRIVACY_VERSION,
  recordConsent,
  TERMS_VERSION,
} from ".";

let test: TestDb;
let accountId: string;

beforeAll(async () => {
  test = await createTestDb();
});

beforeEach(async () => {
  accountId = await addAuthUser(test.client);
  await test.db.insert(accounts).values({ id: accountId, email: "parent@example.com" });
});

afterAll(async () => {
  await test.close();
});

const account = async () => (await test.db.select().from(accounts).where(eq(accounts.id, accountId)))[0]!;

const events = async () =>
  (await test.db.select().from(consentEvents).where(eq(consentEvents.accountId, accountId)))
    .map(({ document, version, userAgent }) => ({ document, version, userAgent }))
    .sort((a, b) => b.document.localeCompare(a.document) || a.version.localeCompare(b.version));

const accept = (input: Partial<Parameters<typeof recordConsent>[1]> = {}, db: Db = test.db) =>
  recordConsent(db, { accountId, termsVersion: "1", privacyVersion: "1", userAgent: "A browser", ...input });

/** The test database, but every update inside a transaction throws: the last write of a consent. */
const failingUpdates = () =>
  ({
    transaction: (run: (tx: Db) => Promise<unknown>) =>
      test.db.transaction((tx) =>
        run(
          new Proxy(tx, {
            get: (target, key) => {
              if (key !== "update") return Reflect.get(target, key);
              return () => {
                throw new Error("the update failed");
              };
            },
          }),
        ),
      ),
  }) as unknown as Db;

describe("recordConsent", () => {
  it("records both documents for a new account", async () => {
    expect(await accept()).toEqual(["terms", "privacy"]);
    expect(await events()).toEqual([
      { document: "terms", version: "1", userAgent: "A browser" },
      { document: "privacy", version: "1", userAgent: "A browser" },
    ]);
    expect(await account()).toMatchObject({
      termsVersion: "1",
      termsAcceptedAt: expect.any(Date),
      privacyVersion: "1",
      privacyAcceptedAt: expect.any(Date),
    });
  });

  it("adds nothing for the same versions, and keeps the accepted times", async () => {
    await accept();
    const before = await account();
    expect(await accept()).toEqual([]);
    expect(await events()).toHaveLength(2);
    expect(await account()).toEqual(before);
  });

  it("changes only the document whose version moved", async () => {
    await accept();
    const before = await account();
    expect(await accept({ termsVersion: "2" })).toEqual(["terms"]);
    expect(await events()).toHaveLength(3);
    const after = await account();
    expect(after.termsVersion).toBe("2");
    expect(after.termsAcceptedAt!.getTime()).toBeGreaterThan(before.termsAcceptedAt!.getTime());
    expect(after.privacyVersion).toBe("1");
    expect(after.privacyAcceptedAt).toEqual(before.privacyAcceptedAt);
  });

  it("brings the account up to date when the event is already there", async () => {
    await test.db.insert(consentEvents).values({ accountId, document: "terms", version: "1" });
    expect(await accept()).toEqual(["privacy"]);
    expect(await events()).toHaveLength(2);
    expect(await account()).toMatchObject({ termsVersion: "1", termsAcceptedAt: expect.any(Date) });
  });

  it("cuts the user agent to 512 characters", async () => {
    await accept({ userAgent: "a".repeat(600) });
    expect((await events()).map((event) => event.userAgent)).toEqual(["a".repeat(512), "a".repeat(512)]);
  });

  it("takes no user agent", async () => {
    await accept({ userAgent: null });
    expect((await events()).map((event) => event.userAgent)).toEqual([null, null]);
  });

  it("leaves neither an event nor a change behind when it fails", async () => {
    await expect(accept({}, failingUpdates())).rejects.toThrow("the update failed");
    expect(await events()).toEqual([]);
    expect(await account()).toMatchObject({ termsVersion: null, privacyVersion: null });
  });

  it("throws for an account that is not there", async () => {
    await expect(accept({ accountId: await addAuthUser(test.client) })).rejects.toThrow("No such account");
  });
});

describe("what is still to accept", () => {
  const current = { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION };

  it.each([
    ["nothing accepted", { termsVersion: null, privacyVersion: null }, ["terms", "privacy"]],
    ["old versions", { termsVersion: "2000-01-01", privacyVersion: "2000-01-01" }, ["terms", "privacy"]],
    ["old terms", { ...current, termsVersion: "2000-01-01" }, ["terms"]],
    ["no privacy notice", { ...current, privacyVersion: null }, ["privacy"]],
    ["the current versions", current, []],
  ])("%s", (_, state, outstanding) => {
    expect(outstandingConsent(state)).toEqual(outstanding);
    expect(needsConsent(state)).toBe(outstanding.length > 0);
  });
});
