import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { eq } from "drizzle-orm";
import { accounts } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { getAccount, isAccountGone, requestPath, requireAccount } from "./gate";

const getClaims = vi.fn();
let headers: Headers;
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("next/navigation", () => import("@/testing/navigation"));
vi.mock("next/headers", () => ({ headers: async () => headers }));

openTestDb();

const email = "parent@example.com";
const signIn = (sub: string, claims = {}) => getClaims.mockResolvedValue({ sub, email, amr: undefined, ...claims });
const askFor = (path: string) => (headers = new Headers({ "x-swistory-path": path }));
const rows = (id: string) => testDb().db.select().from(accounts).where(eq(accounts.id, id));

const agreed = {
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: new Date(),
  privacyVersion: PRIVACY_VERSION,
  privacyAcceptedAt: new Date(),
};

beforeEach(() => {
  askFor("/books/abc?x=1");
});

describe.each([
  ["getAccount", getAccount],
  ["requireAccount", requireAccount],
])("%s", (_, gate) => {
  it("sends a visit with no session to sign in, and back to the page", async () => {
    getClaims.mockResolvedValue(null);

    expect(await redirectFrom(gate)).toBe("/sign-in?next=%2Fbooks%2Fabc%3Fx%3D1");
  });

  it("ends the session of an account whose sign in record is gone", async () => {
    signIn(randomUUID());

    expect(await redirectFrom(gate)).toBe("/auth/ended");
  });

  it("throws, and redirects nobody, when the row cannot be read", async () => {
    signIn("not-an-id");

    await expect(gate()).rejects.toThrow("Failed query");
  });

  it("throws, and redirects nobody, when the row cannot be made, without naming the address", async () => {
    signIn(await addAuthUser(testDb().client), { email: "a\u0000@example.com" });

    const failure = await gate().catch((error: unknown) => error);

    expect(failure).toMatchObject({ message: "Making the account failed: 22021" });
    expect(inspect(failure)).not.toContain("example.com");
  });

  it.each([null, ""])("throws when a new account has no email address (%j)", async (none) => {
    const id = await addAuthUser(testDb().client);
    signIn(id, { email: none });

    await expect(gate()).rejects.toThrow("no email address");
    expect(await rows(id)).toEqual([]);
  });
});

describe("getAccount", () => {
  it("makes a missing row, once", async () => {
    const id = await addAuthUser(testDb().client);
    signIn(id);

    expect(await getAccount()).toMatchObject({ id, email });
    expect(await getAccount()).toMatchObject({ id, email });
    expect(await rows(id)).toHaveLength(1);
  });

  it("asks for no consent", async () => {
    const id = await addAuthUser(testDb().client);
    signIn(id);

    expect(await getAccount()).toMatchObject({ id, termsVersion: null });
  });
});

describe("requireAccount", () => {
  it.each([
    ["nothing", {}],
    ["old terms", { ...agreed, termsVersion: "2000-01-01" }],
  ])("sends an account that agreed to %s to consent, and back to the page", async (_case, consent) => {
    const id = await addAuthUser(testDb().client);
    await testDb().db.insert(accounts).values({ id, email, ...consent });
    signIn(id);

    expect(await redirectFrom(requireAccount)).toBe("/consent?next=%2Fbooks%2Fabc%3Fx%3D1");
  });

  it("returns an account that agreed to both", async () => {
    const id = await addAuthUser(testDb().client);
    await testDb().db.insert(accounts).values({ id, email, ...agreed });
    signIn(id);

    expect(await requireAccount()).toMatchObject({ id, email, termsVersion: TERMS_VERSION });
  });

  it("falls back to My books on a bad path header", async () => {
    askFor("//evil.com");
    signIn(await addAuthUser(testDb().client));

    expect(await redirectFrom(requireAccount)).toBe("/consent?next=%2Fbooks");
  });
});

describe("requestPath", () => {
  it("is the path the proxy saw, or My books", async () => {
    expect(await requestPath()).toBe("/books/abc?x=1");
    headers = new Headers();
    expect(await requestPath()).toBe("/books");
  });
});

describe("isAccountGone", () => {
  const refused = Object.assign(new Error("refused"), { code: "23503" });

  it("finds the code on the error or anywhere under it", () => {
    expect(isAccountGone(refused)).toBe(true);
    expect(isAccountGone(new Error("a", { cause: new Error("b", { cause: refused }) }))).toBe(true);
  });

  it("is false for anything else", () => {
    const circle = new Error("circle");
    circle.cause = new Error("back", { cause: circle });

    for (const other of [circle, Object.assign(new Error("x"), { code: "23505" }), "23503", null, undefined]) {
      expect(isAccountGone(other)).toBe(false);
    }
  });
});
