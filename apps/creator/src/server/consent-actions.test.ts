import { eq } from "drizzle-orm";
import { accounts, consentEvents } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { acceptConsent } from "./consent-actions";

const getClaims = vi.fn();
let headers: Headers;
let failure: Error | undefined;
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("next/navigation", () => import("@/testing/navigation"));
vi.mock("next/headers", () => ({ headers: async () => headers }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));
vi.mock("@swistory/shared/legal", async (original) => {
  const real = await original<typeof import("@swistory/shared/legal")>();
  return {
    ...real,
    recordConsent: (...args: Parameters<typeof real.recordConsent>) =>
      failure ? Promise.reject(failure) : real.recordConsent(...args),
  };
});

openTestDb();

const email = "parent@example.com";
let id: string;

async function makeAccount(consent: Partial<typeof accounts.$inferInsert> = {}) {
  id = await addAuthUser(testDb().client);
  await testDb().db.insert(accounts).values({ id, email, ...consent });
  getClaims.mockResolvedValue({ sub: id, email });
}

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
// As the page sends it: the version of each document it showed.
const shown = { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION };
const accept = (fields: Record<string, string>) => acceptConsent(null, form({ ...shown, ...fields }));
const both = { terms: "on", privacy: "on" };

const events = () => testDb().db.select().from(consentEvents).where(eq(consentEvents.accountId, id));
const account = async () => (await testDb().db.select().from(accounts).where(eq(accounts.id, id)))[0]!;

beforeEach(async () => {
  headers = new Headers({ "x-swistory-path": "/consent?next=%2Fsettings", "user-agent": "A browser" });
  failure = undefined;
  revalidatePath.mockReset();
  await makeAccount();
});

describe("acceptConsent", () => {
  it.each<[string, Record<string, string>]>([
    ["neither box", {}],
    ["only the terms", { terms: "on" }],
    ["only the privacy notice", { privacy: "on" }],
    ["a box that says something else", { terms: "on", privacy: "off" }],
  ])("asks for both with %s ticked, and writes nothing", async (_, fields) => {
    expect(await accept(fields)).toEqual({ error: "Tick both boxes to continue." });
    expect(await events()).toEqual([]);
    expect(await account()).toMatchObject({ termsVersion: null, privacyVersion: null });
  });

  const changed = { error: "This document has just changed. Please read it again." };
  const nothingSaved = async () => {
    expect(await events()).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith("/consent");
  };

  it.each([
    ["terms", { ...both, termsVersion: "2000-01-01" }],
    ["privacy", { ...both, privacyVersion: "2000-01-01" }],
    ["an unticked box's", { termsVersion: "2000-01-01" }],
  ])("saves nothing when the %s version differs from the one shown", async (_, fields) => {
    expect(await accept(fields)).toEqual(changed);
    await nothingSaved();
  });

  it.each(["termsVersion", "privacyVersion"])("saves nothing when %s is missing", async (missing) => {
    const data = form({ ...both, ...shown });
    data.delete(missing);

    expect(await acceptConsent(null, data)).toEqual(changed);
    await nothingSaved();
  });

  it("saves nothing when a document became outstanding after the page loaded", async () => {
    // Only the terms box was on screen.
    const data = form({ terms: "on", termsVersion: TERMS_VERSION });

    expect(await acceptConsent(null, data)).toEqual(changed);
    await nothingSaved();
  });

  it("needs no version of a document already accepted", async () => {
    await makeAccount({ privacyVersion: PRIVACY_VERSION, privacyAcceptedAt: new Date() });

    expect(await redirectFrom(() => acceptConsent(null, form({ terms: "on", termsVersion: TERMS_VERSION })))).toBe(
      "/books",
    );
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("records both with the browser, and goes on to the page asked for", async () => {
    expect(await redirectFrom(() => accept({ ...both, next: "/settings" }))).toBe("/settings");

    expect(await account()).toMatchObject({ termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION });
    expect((await events()).map((event) => [event.document, event.userAgent]).sort()).toEqual([
      ["privacy", "A browser"],
      ["terms", "A browser"],
    ]);
  });

  it("goes to My books for a return path that leaves the app", async () => {
    expect(await redirectFrom(() => accept({ ...both, next: "/.//evil.com" }))).toBe("/books");
  });

  it.each([
    ["terms", { privacyVersion: PRIVACY_VERSION, privacyAcceptedAt: new Date() }],
    ["privacy", { termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() }],
  ])("needs only the %s box when only that is outstanding", async (document, accepted) => {
    await makeAccount(accepted);
    const other = document === "terms" ? "privacy" : "terms";

    expect(await accept({ [other]: "on" })).toEqual({ error: "Tick the box to continue." });
    expect(await events()).toEqual([]);

    expect(await redirectFrom(() => accept({ [document]: "on" }))).toBe("/books");
    expect((await events()).map((event) => event.document)).toEqual([document]);
  });

  it("says so, and logs a code only, when the answer cannot be saved", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    failure = new Error(`Failed query for ${email}`, { cause: Object.assign(new Error("x"), { code: "57014" }) });

    expect(await accept(both)).toEqual({ error: "We could not save your answer. Try again." });

    expect(log.mock.calls).toEqual([["Saving consent failed:", "57014"]]);
    log.mockRestore();
  });

  it("sends a signed out press to sign in, and back to the consent page", async () => {
    getClaims.mockResolvedValue(null);

    expect(await redirectFrom(() => accept(both))).toBe("/sign-in?next=%2Fconsent%3Fnext%3D%252Fsettings");
  });
});
