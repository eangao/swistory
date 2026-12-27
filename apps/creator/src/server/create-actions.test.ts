import { accounts, providerCalls } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { suggestIdeas, writeIdeaFromChips, writeStoryPlan } from "./create-actions";

const getClaims = vi.fn();
let env: Record<string, string> = {};
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("@swistory/shared/env", async (original) => ({
  ...(await original<typeof import("@swistory/shared/env")>()),
  providerEnv: () => env,
}));
vi.mock("next/navigation", () => import("@/testing/navigation"));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-swistory-path": "/create" }) }));

openTestDb();

const plan = { bookId: null, kind: "bible", idea: "the lost sheep", ageBand: "3-5", pageCount: 6 } as const;
const helper = { kind: "bible", ageBand: "3-5" } as const;
const calls = () => testDb().db.select().from(providerCalls);
let id: string;

beforeEach(async () => {
  env = {};
  await testDb().db.delete(providerCalls);
  id = await addAuthUser(testDb().client);
  const agreed = {
    termsVersion: TERMS_VERSION,
    termsAcceptedAt: new Date(),
    privacyVersion: PRIVACY_VERSION,
    privacyAcceptedAt: new Date(),
  };
  await testDb().db.insert(accounts).values({ id, email: "parent@example.com", ...agreed });
  getClaims.mockResolvedValue({ sub: id, email: "parent@example.com", amr: undefined });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("writeStoryPlan", () => {
  it("writes a plan for the signed in account", async () => {
    expect(await writeStoryPlan(plan)).toMatchObject({ status: "ready", scriptureRef: "Luke 15:3-7" });
    expect((await calls()).map((row) => row.accountId)).toEqual([id, id]);
  });

  it.each<[string, unknown]>([
    ["a blank idea", { ...plan, idea: "   " }],
    ["a long idea", { ...plan, idea: "a".repeat(2001) }],
    ["a kind there is not", { ...plan, kind: "x" }],
    ["a draft id that is none", { ...plan, bookId: "1" }],
    ["nothing", undefined],
  ])("refuses %s, and calls no provider", async (_, input) => {
    expect(await writeStoryPlan(input as typeof plan)).toEqual({ status: "error", otherVersion: null });
    expect(await calls()).toEqual([]);
  });

  it("answers a provider's failure with an error and a code in the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    env = { PROVIDER_SCREEN: "mock:fail" };

    expect(await writeStoryPlan(plan)).toEqual({ status: "error", otherVersion: null });
    expect(await calls()).toMatchObject([{ capability: "screen", status: "failed", accountId: id }]);
    expect(log.mock.calls).toEqual([["Writing a story plan failed:", "provider_unavailable"]]);
  });
});

describe("the helpers", () => {
  it("suggests three ideas", async () => {
    expect(await suggestIdeas(helper)).toEqual({ status: "ready", ideas: expect.any(Array) });
  });

  it("writes an idea from the chips tapped", async () => {
    expect(await writeIdeaFromChips({ ...helper, chips: { bibleCharacter: "David", value: "Courage" } })).toEqual({
      status: "ready",
      idea: expect.any(String),
    });
    expect((await calls())[0]!.request).toMatchObject({ input: { bibleCharacter: "David", value: "Courage" } });
  });

  it.each<[string, unknown]>([
    ["a chip not on its list", { bibleCharacter: "Goliath" }],
    ["a group of the other kind", { place: "A farm" }],
    ["a group there is not", { animal: "A cat" }],
    ["no chip", {}],
  ])("refuses %s, and calls no provider", async (_, chips) => {
    const input = { ...helper, chips } as Parameters<typeof writeIdeaFromChips>[0];

    expect(await writeIdeaFromChips(input)).toEqual({ status: "error" });
    expect(await calls()).toEqual([]);
  });

  it("refuses an age there is not", async () => {
    expect(await suggestIdeas({ kind: "bible", ageBand: "1-2" as "3-5" })).toEqual({ status: "error" });
    expect(await calls()).toEqual([]);
  });

  it("answers a failure with an error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    env = { PROVIDER_STORY_PLAN: "mock:fail", PROVIDER_SCREEN: "mock", PROVIDER_PICTURE_CHECK: "mock" };

    expect(await suggestIdeas(helper)).toEqual({ status: "error" });
    expect(await writeIdeaFromChips({ ...helper, chips: { value: "Courage" } })).toEqual({ status: "error" });
    expect(log.mock.calls).toEqual([
      ["Suggesting ideas failed:", "provider_unavailable"],
      ["Writing an idea failed:", "provider_unavailable"],
    ]);
  });
});

describe("signed out", () => {
  it.each<[string, () => Promise<unknown>]>([
    ["writing a plan", () => writeStoryPlan(plan)],
    ["suggesting ideas", () => suggestIdeas(helper)],
    ["writing an idea", () => writeIdeaFromChips({ ...helper, chips: { value: "Courage" } })],
  ])("%s goes to sign in", async (_, press) => {
    getClaims.mockResolvedValue(null);

    expect(await redirectFrom(press)).toBe("/sign-in?next=%2Fcreate");
    expect(await calls()).toEqual([]);
  });
});
