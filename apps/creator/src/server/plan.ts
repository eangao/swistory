import "server-only";
import { getDb } from "@swistory/shared/db";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { PICTURE_STYLES } from "@swistory/shared/db/values";
import { providerEnv } from "@swistory/shared/env";
import { findOtherVersion, lookUpPassage } from "@swistory/story-engine/bible";
import {
  type AgeBand,
  type Capability,
  type MethodInput,
  type MethodName,
  type MethodOutput,
  type PageCount,
  type StoryKind,
  type Translation,
} from "@swistory/story-engine/contract";
import { ProviderError, recordedCall, resolveProvider } from "@swistory/story-engine/providers";
import { getBook } from "@swistory/story-engine/store";
import { NOT_FOR_A_BOOK, PLAN_MAX, type NearPassage, type OtherVersion, type PlanAnswer } from "@/lib/create-state";
import { firstWords } from "@/lib/first-words";
import type { Chips } from "@/lib/idea-choices";
import { TRANSLATION_LABELS } from "@/lib/labels";
import { errorCodes, type Account } from "./gate";

// The provider calls behind the Create screen (the design, sections 7 to 9). Who is asking, and
// whether the input is what the screen offers, is the action's to check.

/** How long each kind of call may take. */
const TIMEOUT_MS = { check: 20_000, plan: 90_000, idea: 45_000 };
const FIRST_WORDS_MAX = 120;

type Writer = Pick<Account, "id" | "settings">;
type PlanInput = {
  bookId: string | null;
  kind: StoryKind;
  idea: string;
  ageBand: AgeBand;
  pageCount: PageCount;
};
/** `Omit` on each member of a union, which stays a union. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A plan answer before the version named in the idea is added to it. */
type Outcome = DistributiveOmit<PlanAnswer, "otherVersion">;

async function call<C extends Capability, M extends MethodName<C>>(
  capability: C,
  method: M,
  input: MethodInput<C, M>,
  timeoutMs: number,
  accountId: string,
  bookId: string | null = null,
): Promise<MethodOutput<C, M>> {
  const adapter = resolveProvider(capability, providerEnv());
  const { output } = await recordedCall(getDb(), { adapter, method, input, context: { timeoutMs }, accountId, bookId });
  return output;
}

/** The family's church, for the calls that write. No key when there is none. */
function churchOf(account: Writer): { church?: string } {
  const { church } = accountSettingsSchema.parse(account.settings);
  return church === null ? {} : { church };
}

/** A passage the lookup found, under its tidy reference. */
export async function provePassage(
  reference: string,
  translation: Translation,
): Promise<{ found: true; reference: string; text: string } | { found: false; tooLong: boolean }> {
  const passage = await lookUpPassage(reference, translation);
  if (!passage.found) return { found: false, tooLong: passage.reason === "too_long" };
  return { found: true, reference: passage.reference, text: passage.text };
}

/** The safety check. A refusal is an answer; anything that goes wrong is thrown. */
export async function checkText(
  accountId: string,
  bookId: string | null,
  text: string,
): Promise<{ allowed: true } | { allowed: false; reason: string | null }> {
  const { allowed, reason } = await call("screen", "check", { text }, TIMEOUT_MS.check, accountId, bookId);
  return allowed ? { allowed } : { allowed, reason };
}

/** A version the idea names that swiStories does not offer, and the Bible used instead. */
export function namedVersion(idea: string, translation: Translation): OtherVersion | null {
  const name = findOtherVersion(idea);
  return name === null ? null : { name, bible: TRANSLATION_LABELS[translation] };
}

async function nearestPassages(references: readonly string[], translation: Translation): Promise<Outcome> {
  const proved = await Promise.all(references.map((reference) => provePassage(reference, translation)));
  const passages = new Map<string, NearPassage>();
  for (const passage of proved) {
    if (!passage.found) continue;
    const { reference, text } = passage;
    passages.set(reference, { reference, firstWords: firstWords(text, FIRST_WORDS_MAX) });
  }
  if (passages.size) return { status: "no_match", passages: [...passages.values()] };
  const tooLong = proved.every((passage) => !passage.found && passage.tooLong);
  return { status: "no_passage", reason: tooLong ? "too_long" : "not_found" };
}

/** An answer the contract takes and this screen cannot use. */
const unfit = () => new ProviderError("invalid_output", "The plan does not fit what was asked");

async function planFor(account: Writer, input: PlanInput, translation: Translation): Promise<Outcome> {
  const { id: accountId } = account;
  const { kind, idea, ageBand, pageCount } = input;
  // A draft that is not the account's own is never put on its calls.
  const draft = input.bookId ? await getBook(getDb(), input.bookId, { ownerId: accountId }) : null;
  const bookId = draft?.id ?? null;

  const safety = await checkText(accountId, bookId, idea);
  if (!safety.allowed) return { status: "declined", reason: safety.reason ?? NOT_FOR_A_BOOK };

  const styleIds = PICTURE_STYLES.map(({ id }) => id);
  const asked = { kind, idea, ageBand, pageCount, styleIds, ...churchOf(account) };
  const result = await call("story_plan", "writePlan", asked, TIMEOUT_MS.plan, accountId, bookId);

  if (result.outcome === "declined") return { status: "declined", reason: result.reason };
  if (result.outcome === "no_match") {
    if (kind !== "bible") throw unfit();
    return nearestPassages(result.nearestRefs, translation);
  }

  const { plan, scriptureRef, value, suggestedStyleIds } = result;
  const fitsKind = kind === "bible" ? scriptureRef !== null && value === null : scriptureRef === null && value !== null;
  if (!fitsKind || plan.length > PLAN_MAX) throw unfit();
  const ready = { status: "ready", plan, value, suggestedStyleIds } as const;
  if (scriptureRef === null) return { ...ready, scriptureRef };

  const passage = await provePassage(scriptureRef, translation);
  if (!passage.found) return { status: "no_passage", reason: passage.tooLong ? "too_long" : "not_found" };
  return { ...ready, scriptureRef: passage.reference };
}

/** The story plan for an idea, or why there is none. It never throws a provider's words. */
export async function writePlanFor(account: Writer, input: PlanInput): Promise<PlanAnswer> {
  let otherVersion: OtherVersion | null = null;
  try {
    const { translation } = accountSettingsSchema.parse(account.settings);
    otherVersion = namedVersion(input.idea, translation);
    return { ...(await planFor(account, input, translation)), otherVersion };
  } catch (error) {
    if (error instanceof ProviderError && error.code === "provider_refused") {
      return { status: "declined", reason: NOT_FOR_A_BOOK, otherVersion };
    }
    console.error("Writing a story plan failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error", otherVersion: null };
  }
}

/** Three ideas to pick from. Throws when the call fails. */
export async function ideasFor(account: Writer, input: { kind: StoryKind; ageBand: AgeBand }): Promise<string[]> {
  const asked = { ...input, ...churchOf(account) };
  return (await call("story_plan", "suggestIdeas", asked, TIMEOUT_MS.idea, account.id)).ideas;
}

/** One idea from the chips tapped. Throws when the call fails. */
export async function ideaFromChipsFor(
  account: Writer,
  { kind, ageBand, chips }: { kind: StoryKind; ageBand: AgeBand; chips: Chips },
): Promise<string> {
  const asked = { kind, ageBand, ...chips, ...churchOf(account) };
  return (await call("story_plan", "ideaFromChoices", asked, TIMEOUT_MS.idea, account.id)).idea;
}
