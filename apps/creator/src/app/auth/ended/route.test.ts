import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { accounts } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { GET } from "./route";

const getClaims = vi.fn();
const endSession = vi.fn();
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/auth/end-session", () => ({ endSession: () => endSession() }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("next/navigation", () => import("@/testing/navigation"));

openTestDb();

const email = "parent@example.com";
const signIn = (sub: string, claims = {}) => getClaims.mockResolvedValue({ sub, email, amr: undefined, ...claims });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/auth/ended", () => {
  it("goes to sign in with no session", async () => {
    getClaims.mockResolvedValue(null);

    expect(await redirectFrom(GET)).toBe("/sign-in");
    expect(endSession).not.toHaveBeenCalled();
  });

  it("leaves an account that is there signed in", async () => {
    const id = await addAuthUser(testDb().client);
    await testDb().db.insert(accounts).values({ id, email });
    signIn(id);

    expect(await redirectFrom(GET)).toBe("/books");
    expect(endSession).not.toHaveBeenCalled();
  });

  it("leaves an account whose row can be made signed in", async () => {
    const id = await addAuthUser(testDb().client);
    signIn(id);

    expect(await redirectFrom(GET)).toBe("/books");
    expect(await testDb().db.select().from(accounts).where(eq(accounts.id, id))).toHaveLength(1);
    expect(endSession).not.toHaveBeenCalled();
  });

  it("ends the session of an account that is gone, then says so at sign in", async () => {
    signIn(randomUUID());

    expect(await redirectFrom(GET)).toBe("/sign-in?notice=account_missing");
    expect(endSession).toHaveBeenCalledOnce();
  });

  it.each([
    ["a database failure", { sub: "not-an-id" }, "Failed query"],
    ["a session with no email address", { email: null }, "no email address"],
  ])("throws on %s, and signs nobody out", async (_case, claims, message) => {
    signIn(await addAuthUser(testDb().client), claims);

    await expect(GET()).rejects.toThrow(message);
    expect(endSession).not.toHaveBeenCalled();
  });
});
