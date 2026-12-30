import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import { accountSettingsSchema, type AccountSettings } from "@swistory/shared/db/account-settings";
import { accounts, providerCalls } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { ProviderError } from "@swistory/story-engine/providers";
import { CHURCH_REFUSED } from "@/lib/church-choices";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { saveSetting } from "./settings-actions";

const getClaims = vi.fn();
const revalidatePath = vi.fn();
let queries: string[] | undefined;
/** Runs in place of the mock's safety check, for one test. Answering nothing leaves it to the mock. */
const checking = vi.hoisted(() => ({ run: undefined as (() => unknown) | undefined }));
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/db", () => ({
  // The same database; with `queries` set, each statement is noted there.
  getDb: () => {
    const noted = queries;
    if (!noted) return testDb().db;
    return drizzle(testDb().client, { casing: "snake_case", logger: { logQuery: (query) => void noted.push(query) } });
  },
}));
vi.mock("@swistory/story-engine/providers", async (original) => {
  const real = await original<typeof import("@swistory/story-engine/providers")>();
  return {
    ...real,
    resolveProvider: () => {
      const adapter = real.resolveProvider("screen", {});
      const check: typeof adapter.check = async (input, context) => {
        const output = checking.run?.() as { allowed: boolean; reason: string | null } | undefined;
        return output ? { output, costUsd: 0, providerRequestId: null } : adapter.check(input, context);
      };
      return { ...adapter, check };
    },
  };
});
vi.mock("next/navigation", () => import("@/testing/navigation"));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-swistory-path": "/settings" }) }));
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));
// Item 12 fills the real list of voices.
vi.mock("@/lib/setting-choices", async (original) => ({
  ...(await original<typeof import("@/lib/setting-choices")>()),
  VOICE_CHOICES: [{ id: "voice-a", name: "Voice A", description: "Calm" }],
}));

openTestDb();

const DEFAULTS = accountSettingsSchema.parse({});
const others: AccountSettings = {
  voiceId: "voice-old",
  translation: "kjv",
  jesusDepiction: null,
  movement: false,
  tapSounds: false,
  autoPageTurn: true,
  church: "Old church",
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

const checks = () => testDb().db.select().from(providerCalls).where(eq(providerCalls.accountId, id));

beforeEach(async () => {
  queries = undefined;
  checking.run = undefined;
  revalidatePath.mockReset();
  await signIn(others);
});

describe("saveSetting", () => {
  it.each([
    ["translation", "web"],
    ["voiceId", "voice-a"],
    ["jesusDepiction", "face"],
    ["jesusDepiction", "no-face"],
    ["jesusDepiction", "not-drawn"],
    ["movement", true],
    ["tapSounds", true],
    ["autoPageTurn", false],
    ["church", "Catholic"],
  ] as const)("saves %s and leaves the others as they were", async (field, value) => {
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
    ["a picture choice there is not", { field: "jesusDepiction", value: "near" }],
    ["a picture choice that is a number", { field: "jesusDepiction", value: 7 }],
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

describe("saving a church", () => {
  const typed = { field: "church", value: "Iglesia ni Cristo" } as const;

  it.each([null, "Catholic", "Protestant and Evangelical"])("saves %s with no check", async (value) => {
    expect(await saveSetting({ field: "church", value })).toEqual({ status: "saved" });

    expect(await stored()).toEqual({ ...others, church: value });
    expect(await checks()).toEqual([]);
  });

  it("checks a typed church, and saves it without the spaces around it", async () => {
    expect(await saveSetting({ field: "church", value: "  Iglesia ni Cristo " })).toEqual({ status: "saved" });

    expect(await stored()).toEqual({ ...others, church: "Iglesia ni Cristo" });
    expect(await checks()).toMatchObject([
      { capability: "screen", status: "done", bookId: null, request: { input: { text: "Iglesia ni Cristo" } } },
    ]);
  });

  // Made inside it, the call would hold the lock while the provider works.
  it("checks before the transaction that saves", async () => {
    const seen: string[] = (queries = []);
    checking.run = () => void seen.push("check");
    const { client } = testDb();
    const run = client.transaction.bind(client);
    const transaction = vi.spyOn(client, "transaction").mockImplementation(async (work) => {
      seen.push("begin");
      const result = await run(work);
      seen.push("commit");
      return result;
    });
    expect(await saveSetting(typed)).toEqual({ status: "saved" });
    transaction.mockRestore();

    expect(seen.slice(seen.indexOf("check"))).toEqual([
      "check",
      // The call's own row is closed, and let go, before the save begins.
      "begin",
      expect.stringMatching(/^select .* from "provider_calls" .* for update$/),
      expect.stringMatching(/^update "provider_calls"/),
      "commit",
      "begin",
      expect.stringMatching(/^select "settings" from "accounts" .* for update$/),
      expect.stringMatching(/^update "accounts"/),
      "commit",
    ]);
    expect(seen[seen.indexOf("check") - 1]).toBe("commit");
  });

  it("gives the check's reason when it refuses, and keeps the old church", async () => {
    expect(await saveSetting({ field: "church", value: "a monster" })).toEqual({
      status: "refused",
      reason: expect.stringMatching(/frightening/),
    });

    expect(await stored()).toEqual(others);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each<[string, () => unknown]>([
    ["the check gives no reason", () => ({ allowed: false, reason: null })],
    [
      "the provider refuses to look",
      () => {
        throw new ProviderError("provider_refused", "secret words from the provider");
      },
    ],
  ])("has words of its own when %s", async (_, run) => {
    checking.run = run;

    expect(await saveSetting(typed)).toEqual({ status: "refused", reason: CHURCH_REFUSED });
    expect(await stored()).toEqual(others);
  });

  it("is an error when the check fails, keeps the old church, and logs a code only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    checking.run = () => {
      throw new ProviderError("provider_unavailable", "secret words from the provider");
    };

    expect(await saveSetting(typed)).toEqual({ status: "error" });

    expect(await stored()).toEqual(others);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(log.mock.calls).toEqual([["Checking a church failed:", "provider_unavailable"]]);
    log.mockRestore();
  });

  it.each<[string, unknown]>([
    ["no words", ""],
    ["81 characters", "a".repeat(81)],
    ["a number", 7],
  ])("refuses %s with no check", async (_, value) => {
    expect(await saveSetting({ field: "church", value })).toEqual({ status: "error" });

    expect(await stored()).toEqual(others);
    expect(await checks()).toEqual([]);
  });
});
