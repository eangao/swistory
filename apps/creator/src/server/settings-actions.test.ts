import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import { accountSettingsSchema, type AccountSettings } from "@swistory/shared/db/account-settings";
import { accounts } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { saveSetting } from "./settings-actions";

const getClaims = vi.fn();
const revalidatePath = vi.fn();
let queries: string[] | undefined;
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/db", () => ({
  // The same database; with `queries` set, each statement is noted there.
  getDb: () => {
    const noted = queries;
    if (!noted) return testDb().db;
    return drizzle(testDb().client, { casing: "snake_case", logger: { logQuery: (query) => void noted.push(query) } });
  },
}));
vi.mock("next/navigation", () => import("@/testing/navigation"));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-swistory-path": "/settings" }) }));
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));
// Items 11 and 12 fill the real lists.
vi.mock("@/lib/setting-choices", () => ({
  VOICE_CHOICES: [{ id: "voice-a", name: "Voice A", description: "Calm" }],
  JESUS_CHOICES: [{ id: "far", name: "From far away", description: "Seen from behind" }],
}));

openTestDb();

const DEFAULTS = accountSettingsSchema.parse({});
const others: AccountSettings = {
  voiceId: "voice-old",
  translation: "kjv",
  jesusDepiction: "old",
  movement: false,
  tapSounds: false,
  autoPageTurn: true,
};
let id: string;

async function signIn(settings: Record<string, unknown> = {}, consent = true) {
  id = await addAuthUser(testDb().client);
  const agreed = {
    termsVersion: TERMS_VERSION,
    termsAcceptedAt: new Date(),
    privacyVersion: PRIVACY_VERSION,
    privacyAcceptedAt: new Date(),
  };
  await testDb().db.insert(accounts).values({ id, email: "parent@example.com", settings, ...(consent && agreed) });
  getClaims.mockResolvedValue({ sub: id, email: "parent@example.com", amr: undefined });
}
const stored = async (of = id) =>
  (await testDb().db.select().from(accounts).where(eq(accounts.id, of)))[0]!.settings;

beforeEach(async () => {
  queries = undefined;
  revalidatePath.mockReset();
  await signIn(others);
});

describe("saveSetting", () => {
  it.each([
    ["translation", "web"],
    ["voiceId", "voice-a"],
    ["jesusDepiction", "far"],
    ["movement", true],
    ["tapSounds", true],
    ["autoPageTurn", false],
  ] as const)("saves %s and leaves the other five as they were", async (field, value) => {
    expect(await saveSetting({ field, value })).toEqual({ status: "saved" });

    expect(await stored()).toEqual({ ...others, [field]: value });
    // Or going back to Settings would show the page as it was before the change.
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/settings");
  });

  it("reads an empty column as the defaults", async () => {
    await signIn({});

    expect(await saveSetting({ field: "movement", value: false })).toEqual({ status: "saved" });
    expect(await stored()).toEqual({ ...DEFAULTS, movement: false });
  });

  it.each<[string, unknown]>([
    ["an unknown field", { field: "pictureCredits", value: 100 }],
    ["a name every object has", { field: "constructor", value: "x" }],
    ["a wrong type", { field: "movement", value: "true" }],
    // A default would fill it in, and undo what was chosen.
    ["no value", { field: "movement" }],
    ["a translation there is not", { field: "translation", value: "niv" }],
    ["a voice not in the list", { field: "voiceId", value: "sample" }],
    ["a picture choice not in the list", { field: "jesusDepiction", value: "near" }],
    ["an emptied picture choice", { field: "jesusDepiction", value: null }],
    ["nothing", undefined],
  ])("refuses %s, and writes nothing", async (_, change) => {
    expect(await saveSetting(change as Parameters<typeof saveSetting>[0])).toEqual({ status: "error" });

    expect(await stored()).toEqual(others);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps both of two saves made at once", async () => {
    await signIn({});

    await Promise.all([
      saveSetting({ field: "movement", value: false }),
      saveSetting({ field: "tapSounds", value: false }),
    ]);

    expect(await stored()).toEqual({ ...DEFAULTS, movement: false, tapSounds: false });
  });

  // The test database runs one transaction at a time, so it cannot show the lock at work.
  it("reads the settings under a lock, in the transaction that writes them", async () => {
    const seen: string[] = (queries = []);
    const { client } = testDb();
    const run = client.transaction.bind(client);
    const transaction = vi.spyOn(client, "transaction").mockImplementation(async (work) => {
      seen.push("begin");
      const result = await run(work);
      seen.push("commit");
      return result;
    });
    await saveSetting({ field: "movement", value: true });
    transaction.mockRestore();

    expect(seen.slice(seen.indexOf("begin"))).toEqual([
      "begin",
      expect.stringMatching(/^select "settings" from "accounts" .* for update$/),
      expect.stringMatching(/^update "accounts"/),
      "commit",
    ]);
  });

  it("changes no other account", async () => {
    const other = id;
    await signIn({});
    await saveSetting({ field: "movement", value: false });

    expect(await stored(other)).toEqual(others);
  });

  it("says so, and logs a code only, when the database fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("Failed query for parent@example.com", {
      cause: Object.assign(new Error("x"), { code: "57014" }),
    });
    const transaction = vi.spyOn(testDb().db, "transaction").mockRejectedValue(failure);

    expect(await saveSetting({ field: "movement", value: true })).toEqual({ status: "error" });

    expect(log.mock.calls).toEqual([["Saving a setting failed:", "57014"]]);
    transaction.mockRestore();
    log.mockRestore();
  });

  it("sends a signed out press to sign in, and back to Settings", async () => {
    getClaims.mockResolvedValue(null);

    expect(await redirectFrom(() => saveSetting({ field: "movement", value: true }))).toBe("/sign-in?next=%2Fsettings");
  });

  it("asks for consent first", async () => {
    await signIn({}, false);

    expect(await redirectFrom(() => saveSetting({ field: "movement", value: false }))).toBe("/consent?next=%2Fsettings");
    expect(await stored()).toEqual({});
  });
});
