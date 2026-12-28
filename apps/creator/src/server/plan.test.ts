import { eq } from "drizzle-orm";
import { accounts, providerCalls } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import type { MethodName, MethodOutput } from "@swistory/story-engine/contract";
import { ProviderError, resolveProvider, type Adapter } from "@swistory/story-engine/providers";
import { honestyDraft, sampleBook } from "@swistory/story-engine/sample/book";
import { createBook, ensureAccount } from "@swistory/story-engine/store";
import { NOT_FOR_A_BOOK } from "@/lib/create-state";
import { openTestDb, testDb } from "@/testing/db";
import { checkText, ideaFromChipsFor, ideasFor, namedVersion, provePassage, writePlanFor } from "./plan";

// A provider the mock cannot play: `answers` replaces one method, for one test.
const answers = vi.hoisted(() => new Map<string, () => unknown>());
/** The time limit each method was given. */
const limits = vi.hoisted(() => new Map<string, number | undefined>());
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("@swistory/story-engine/providers", async (original) => {
  const real = await original<typeof import("@swistory/story-engine/providers")>();
  return {
    ...real,
    resolveProvider: (...[capability, env]: Parameters<typeof real.resolveProvider>) => {
      const adapter = { ...real.resolveProvider(capability, env) } as Record<string, unknown>;
      for (const [method, run] of Object.entries(adapter)) {
        if (typeof run !== "function") continue;
        adapter[method] = async (input: unknown, context: { timeoutMs?: number }) => {
          limits.set(method, context.timeoutMs);
          const answer = answers.get(method);
          return answer ? { output: answer(), costUsd: 0, providerRequestId: null } : run(input, context);
        };
      }
      return adapter as unknown as Adapter<typeof capability>;
    },
  };
});

openTestDb();

const answerWith = <M extends MethodName<"story_plan">>(method: M, output: MethodOutput<"story_plan", M>) =>
  answers.set(method, () => output);
const throwFrom = (method: "writePlan" | "check", error: Error) =>
  answers.set(method, () => {
    throw error;
  });

const writePlan = resolveProvider("story_plan", {}).writePlan;
type Ready = Extract<MethodOutput<"story_plan", "writePlan">, { outcome: "ready" }>;
let sample: Ready;

const newAccount = async (settings: Record<string, unknown> = {}) => {
  const id = await addAuthUser(testDb().client);
  await ensureAccount(testDb().db, { id, email: "parent@example.com" });
  await testDb().db.update(accounts).set({ settings }).where(eq(accounts.id, id));
  return { id, settings };
};
const asked = (idea = "the lost sheep", kind: "bible" | "character" = "bible") => ({
  bookId: null as string | null,
  kind,
  idea,
  ageBand: "3-5" as const,
  pageCount: 6 as const,
});
const rows = async () =>
  (await testDb().db.select().from(providerCalls))
    .map(({ capability, status, accountId, bookId }) => ({ capability, status, accountId, bookId }))
    .sort((a, b) => a.capability.localeCompare(b.capability));

let account: Awaited<ReturnType<typeof newAccount>>;

beforeAll(async () => {
  const input = { kind: "bible", idea: "sheep", ageBand: "3-5", pageCount: 6, styleIds: ["clay-3d", "crayon-drawing"] };
  sample = (await writePlan(input as Parameters<typeof writePlan>[0], {})).output as Ready;
});
beforeEach(async () => {
  answers.clear();
  limits.clear();
  await testDb().db.delete(providerCalls);
  account = await newAccount();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("the time limits", () => {
  it("gives a check 20 seconds, a plan 90, and an idea 45", async () => {
    await writePlanFor(account, asked());
    await ideasFor(account, { kind: "bible", ageBand: "3-5" });
    await ideaFromChipsFor(account, { kind: "bible", ageBand: "3-5", chips: { value: "Courage" } });

    expect(Object.fromEntries(limits)).toEqual({
      check: 20_000,
      writePlan: 90_000,
      suggestIdeas: 45_000,
      ideaFromChoices: 45_000,
    });
  });
});

describe("writePlanFor", () => {
  it("answers with the plan, its passage, and two styles", async () => {
    expect(await writePlanFor(account, asked())).toEqual({
      status: "ready",
      plan: sampleBook.storyPlan,
      scriptureRef: "Luke 15:3-7",
      value: null,
      suggestedStyleIds: [expect.any(String), expect.any(String)],
      otherVersion: null,
    });
  });

  it("answers a character-building story with a value and no passage", async () => {
    expect(await writePlanFor(account, asked("telling the truth", "character"))).toMatchObject({
      status: "ready",
      scriptureRef: null,
      value: honestyDraft.value,
    });
  });

  it("records both calls against the account and its draft", async () => {
    const draft = await createBook(testDb().db, account.id, sampleBook);
    await writePlanFor(account, { ...asked(), bookId: draft.id });

    const own = { accountId: account.id, bookId: draft.id, status: "done" };
    expect(await rows()).toEqual([
      { capability: "screen", ...own },
      { capability: "story_plan", ...own },
    ]);
  });

  it("records no draft that is another account's", async () => {
    const other = await newAccount();
    const draft = await createBook(testDb().db, other.id, sampleBook);

    expect(await writePlanFor(account, { ...asked(), bookId: draft.id })).toMatchObject({ status: "ready" });
    expect((await rows()).map((row) => row.bookId)).toEqual([null, null]);
  });

  it("is declined by the safety check before the plan writer is asked", async () => {
    expect(await writePlanFor(account, asked("a monster"))).toEqual({
      status: "declined",
      reason: expect.stringMatching(/frightening/),
      otherVersion: null,
    });
    expect((await rows()).map((row) => row.capability)).toEqual(["screen"]);
  });

  it("has words of its own when the check gives no reason", async () => {
    answers.set("check", () => ({ allowed: false, reason: null }));

    expect(await writePlanFor(account, asked())).toMatchObject({ status: "declined", reason: NOT_FOR_A_BOOK });
  });

  it("gives the plan writer's reason when it declines", async () => {
    answerWith("writePlan", { outcome: "declined", reason: "Not that one." });

    expect(await writePlanFor(account, asked())).toMatchObject({ status: "declined", reason: "Not that one." });
  });

  it.each(["writePlan", "check"] as const)("is declined, not an error, when %s is refused", async (method) => {
    throwFrom(method, new ProviderError("provider_refused", "no"));

    expect(await writePlanFor(account, asked())).toEqual({
      status: "declined",
      reason: NOT_FOR_A_BOOK,
      otherVersion: null,
    });
  });

  it.each(["web", "kjv"] as const)("offers the two nearest passages with their first words (%s)", async (translation) => {
    const own = await newAccount({ translation });
    const answer = await writePlanFor(own, asked("a dragon"));

    const expected = await Promise.all(
      ["Matthew 21:1-11", "Mark 4:35-41"].map(async (reference) => {
        const passage = await provePassage(reference, translation);
        if (!passage.found) throw new Error("The sample reference must be real");
        return { reference, start: passage.text.slice(0, 30) };
      }),
    );
    expect(answer.status).toBe("no_match");
    if (answer.status !== "no_match") return;
    expect(answer.passages.map((passage) => passage.reference)).toEqual(expected.map((each) => each.reference));
    answer.passages.forEach((passage, i) => {
      expect(passage.firstWords.startsWith(expected[i]!.start)).toBe(true);
      expect(passage.firstWords.length).toBeLessThanOrEqual(120);
    });
  });

  it("leaves out a nearest passage the lookup does not find", async () => {
    answerWith("writePlan", { outcome: "no_match", nearestRefs: ["Luke 99:1", "Mark 4:35-41"] });

    expect(await writePlanFor(account, asked())).toMatchObject({
      status: "no_match",
      passages: [{ reference: "Mark 4:35-41" }],
    });
  });

  it("offers the same passage once", async () => {
    answerWith("writePlan", { outcome: "no_match", nearestRefs: ["mark  4 : 35 – 41", "Mark 4:35-41"] });

    const answer = await writePlanFor(account, asked());
    expect(answer.status === "no_match" && answer.passages.map((p) => p.reference)).toEqual(["Mark 4:35-41"]);
  });

  it.each([
    ["not_found", ["Luke 99:1", "Mark 99:1"]],
    ["too_long", ["Psalms", "Psalms"]],
  ] as const)("says %s when neither nearest passage can be used", async (reason, nearestRefs) => {
    answerWith("writePlan", { outcome: "no_match", nearestRefs: [...nearestRefs] as [string, string] });

    expect(await writePlanFor(account, asked())).toEqual({ status: "no_passage", reason, otherVersion: null });
  });

  it.each([
    ["not_found", "Luke 99:1"],
    ["too_long", "Psalms"],
  ] as const)("shows no plan whose passage is %s", async (reason, scriptureRef) => {
    answerWith("writePlan", { ...sample, scriptureRef });

    expect(await writePlanFor(account, asked())).toEqual({ status: "no_passage", reason, otherVersion: null });
  });

  it("carries the lookup's tidy reference", async () => {
    answerWith("writePlan", { ...sample, scriptureRef: "luke  15 : 3 – 7" });

    expect(await writePlanFor(account, asked())).toMatchObject({ scriptureRef: "Luke 15:3-7" });
  });

  it.each<[string, "bible" | "character", () => void]>([
    ["a Bible plan with a value", "bible", () => answerWith("writePlan", { ...sample, scriptureRef: null, value: "honesty" })],
    ["a character plan with a passage", "character", () => answerWith("writePlan", sample)],
    ["no passage match for a character story", "character", () =>
      answerWith("writePlan", { outcome: "no_match", nearestRefs: ["Matthew 21:1-11", "Mark 4:35-41"] })],
    ["a plan over 1,500 characters", "bible", () => answerWith("writePlan", { ...sample, plan: "a".repeat(1501) })],
  ])("is an error for %s", async (_, kind, arrange) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    arrange();

    expect(await writePlanFor(account, asked("an idea", kind))).toEqual({ status: "error", otherVersion: null });
    expect(log.mock.calls).toEqual([["Writing a story plan failed:", "invalid_output"]]);
  });

  it("is an error when the provider fails, and logs its code only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    throwFrom("writePlan", new ProviderError("provider_unavailable", "secret words from the provider"));

    expect(await writePlanFor(account, asked("from the NIV"))).toEqual({ status: "error", otherVersion: null });
    expect(await rows()).toMatchObject([{ status: "done" }, { capability: "story_plan", status: "failed" }]);
    expect(log.mock.calls).toEqual([["Writing a story plan failed:", "provider_unavailable"]]);
  });

  it.each([
    ["web", "World English Bible"],
    ["kjv", "King James Version"],
  ])("names another version found in the idea, and the account's own Bible (%s)", async (translation, bible) => {
    const own = await newAccount({ translation });

    expect(await writePlanFor(own, asked("the lost sheep from the NIV"))).toMatchObject({
      status: "ready",
      otherVersion: { name: "NIV", bible },
    });
  });
});

describe("the pieces", () => {
  it("proves a reference, or says whether it was too long", async () => {
    expect(await provePassage("luke  15 : 3 – 7", "web")).toEqual({
      found: true,
      reference: "Luke 15:3-7",
      text: expect.any(String),
    });
    expect(await provePassage("Luke 99:1", "web")).toEqual({ found: false, tooLong: false });
    expect(await provePassage("Psalms", "web")).toEqual({ found: false, tooLong: true });
  });

  it("checks a text", async () => {
    expect(await checkText(account.id, null, "sheep")).toEqual({ allowed: true });
    expect(await checkText(account.id, null, "a monster")).toEqual({ allowed: false, reason: expect.any(String) });
  });

  it("notices only a version swiStories does not offer", () => {
    expect(namedVersion("Psalm 23 NIV", "web")).toEqual({ name: "NIV", bible: "World English Bible" });
    expect(namedVersion("Psalm 23 KJV", "web")).toBeNull();
    expect(namedVersion("a sheep", "kjv")).toBeNull();
  });

  it("gets three ideas, and one idea from chips, recorded against the account", async () => {
    expect(await ideasFor(account, { kind: "bible", ageBand: "3-5" })).toHaveLength(3);
    expect(
      await ideaFromChipsFor(account, { kind: "bible", ageBand: "3-5", chips: { bibleCharacter: "David" } }),
    ).toEqual(expect.any(String));
    const row = { capability: "story_plan", status: "done", accountId: account.id, bookId: null };
    expect(await rows()).toEqual([row, row]);
  });
});

describe("the family's church", () => {
  /** Asks for a plan, ideas, and an idea, and answers what each method was given. */
  async function askAll(settings: Record<string, unknown>) {
    const own = await newAccount(settings);
    expect(await writePlanFor(own, asked())).toMatchObject({ status: "ready" });
    await ideasFor(own, { kind: "bible", ageBand: "3-5" });
    await ideaFromChipsFor(own, { kind: "bible", ageBand: "3-5", chips: { value: "Courage" } });
    const calls = await testDb().db.select().from(providerCalls);
    return Object.fromEntries(
      calls.map(({ request }) => {
        const { method, input } = request as { method: string; input: object };
        return [method, input];
      }),
    );
  }
  const WRITERS = ["writePlan", "suggestIdeas", "ideaFromChoices"];

  it("is given to every writer, and never to the safety check", async () => {
    const { check, ...writers } = await askAll({ church: "Catholic" });

    expect(Object.keys(writers).sort()).toEqual([...WRITERS].sort());
    for (const method of WRITERS) expect(writers[method], method).toMatchObject({ church: "Catholic" });
    expect(check).toEqual({ text: "the lost sheep" });
  });

  it("is left out when there is none", async () => {
    const given = await askAll({});

    for (const method of [...WRITERS, "check"]) {
      expect(given[method], method).toBeDefined();
      expect(given[method], method).not.toHaveProperty("church");
    }
  });
});
