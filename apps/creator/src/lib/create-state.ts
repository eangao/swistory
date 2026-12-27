import { PICTURE_STYLES, type AgeBand, type PageCount, type PictureStyle, type StoryKind } from "@swistory/shared/db/values";
import type { BookChoices } from "@swistory/story-engine/contract";
import { ageLabel, KIND_LABELS } from "./labels";

// The rules of the Create screen (the design, sections 5 to 8), with no browser and no server.

/** The most a grown-up may type into a plan. The contract allows more. */
export const PLAN_MAX = 1500;
export const NOT_FOR_A_BOOK = "That idea is not one we can make into a children's book. Try a different one.";

/** What the screen holds of a book. The Bible for the verses is the account's setting, added when saving. */
export type DraftChoices = Omit<BookChoices, "translation">;
/** A Bible version named in the idea that swiStories does not offer, and the one used instead. */
export type OtherVersion = { name: string; bible: string };
export type OpenDraft = { id: string; choices: DraftChoices; otherVersion: OtherVersion | null };
export type NearPassage = { reference: string; firstWords: string };

export type PlanAnswer = { otherVersion: OtherVersion | null } & (
  | {
      status: "ready";
      plan: string;
      scriptureRef: string | null;
      value: string | null;
      suggestedStyleIds: [PictureStyle, PictureStyle];
    }
  | { status: "no_match"; passages: NearPassage[] }
  | { status: "no_passage"; reason: "not_found" | "too_long" }
  | { status: "declined"; reason: string }
  | { status: "error" }
);

/** The age and length a plan was written for. */
export type Made = { ageBand: AgeBand; pageCount: PageCount };

export type ReadyPlan = {
  step: "ready";
  text: string;
  /** The words as they were written for the grown-up. Null on a reopened draft: no column keeps them. */
  written: string | null;
  scriptureRef: string | null;
  value: string | null;
  suggested: readonly PictureStyle[];
  /** Null on a reopened draft: no column keeps it. */
  writtenFor: Made | null;
  /** What was chosen when the grown-up pressed "Keep this plan". */
  keptFor: Made | null;
  /** Asking for another version failed, and this is the last one. */
  failed: boolean;
};

export type PlanView =
  | { step: "hidden" }
  | { step: "writing"; request: number; made: Made; before: ReadyPlan | null }
  | ReadyPlan
  | { step: "no_match"; passages: NearPassage[] }
  | { step: "no_passage"; reason: "not_found" | "too_long" }
  | { step: "declined"; reason: string }
  | { step: "error" };

export type CreateState = {
  kind: StoryKind;
  idea: string;
  /** The idea the plan was asked from, for saving while the box is empty. */
  planIdea: string;
  ageBand: AgeBand;
  pageCount: PageCount;
  styleId: PictureStyle;
  styleChosen: boolean;
  otherVersion: OtherVersion | null;
  plan: PlanView;
};

export type CreateAction =
  | { type: "kind"; kind: StoryKind }
  | { type: "idea"; idea: string }
  | { type: "age"; ageBand: AgeBand }
  | { type: "length"; pageCount: PageCount }
  | { type: "style"; styleId: PictureStyle }
  | { type: "plan"; text: string }
  | { type: "keep" }
  | { type: "clear" }
  /** `kind` and `idea` are set together with the start of writing. */
  | { type: "write"; request: number; kind?: StoryKind; idea?: string }
  | { type: "answer"; request: number; answer: PlanAnswer };

export function firstState(draft: OpenDraft | null): CreateState {
  if (!draft) {
    return {
      kind: "bible",
      idea: "",
      planIdea: "",
      ageBand: "6-8",
      pageCount: 6,
      styleId: PICTURE_STYLES[0]!.id,
      styleChosen: false,
      otherVersion: null,
      plan: { step: "hidden" },
    };
  }
  const { kind, idea, storyPlan, scriptureRef, value, ageBand, pageCount, styleId } = draft.choices;
  return {
    kind,
    idea,
    planIdea: idea,
    ageBand,
    pageCount,
    styleId,
    // A saved style is not replaced by the next plan's suggestion.
    styleChosen: true,
    otherVersion: draft.otherVersion,
    plan: {
      step: "ready",
      text: storyPlan,
      written: null,
      scriptureRef,
      value,
      suggested: [],
      writtenFor: null,
      keptFor: null,
      failed: false,
    },
  };
}

/** A plan of the other kind of story is removed. The idea stays. */
function withKind(state: CreateState, kind: StoryKind): CreateState {
  if (kind === state.kind) return state;
  return { ...state, kind, otherVersion: null, plan: { step: "hidden" } };
}

/** The plan to come back to if this request fails, also when it replaces a request still out. */
function lastPlan(plan: PlanView): ReadyPlan | null {
  if (plan.step === "ready") return plan;
  return plan.step === "writing" ? plan.before : null;
}

function answered(state: CreateState, request: number, answer: PlanAnswer): CreateState {
  // A late answer is dropped: the kind was changed, or a newer plan was asked for.
  if (state.plan.step !== "writing" || state.plan.request !== request) return state;
  const { made, before } = state.plan;
  if (answer.status === "error") {
    return { ...state, plan: before ? { ...before, failed: true } : { step: "error" } };
  }
  const next = { ...state, otherVersion: answer.otherVersion };
  switch (answer.status) {
    case "ready":
      return {
        ...next,
        styleId: state.styleChosen ? state.styleId : answer.suggestedStyleIds[0],
        plan: {
          step: "ready",
          text: answer.plan,
          written: answer.plan,
          scriptureRef: answer.scriptureRef,
          value: answer.value,
          suggested: answer.suggestedStyleIds,
          writtenFor: made,
          keptFor: null,
          failed: false,
        },
      };
    case "no_match":
      return { ...next, plan: { step: "no_match", passages: answer.passages } };
    case "no_passage":
      return { ...next, plan: { step: "no_passage", reason: answer.reason } };
    case "declined":
      return { ...next, plan: { step: "declined", reason: answer.reason } };
  }
}

export function createReducer(state: CreateState, action: CreateAction): CreateState {
  switch (action.type) {
    case "kind":
      return withKind(state, action.kind);
    case "idea":
      return { ...state, idea: action.idea };
    case "age":
      return { ...state, ageBand: action.ageBand };
    case "length":
      return { ...state, pageCount: action.pageCount };
    case "style":
      return { ...state, styleId: action.styleId, styleChosen: true };
    case "plan":
      if (state.plan.step !== "ready") return state;
      return { ...state, plan: { ...state.plan, text: action.text.slice(0, PLAN_MAX), failed: false } };
    case "keep":
      if (state.plan.step !== "ready") return state;
      return { ...state, plan: { ...state.plan, keptFor: { ageBand: state.ageBand, pageCount: state.pageCount } } };
    case "clear":
      return { ...state, plan: { step: "hidden" } };
    case "write": {
      const ofKind = withKind(state, action.kind ?? state.kind);
      const next = { ...ofKind, idea: action.idea ?? ofKind.idea };
      return {
        ...next,
        planIdea: next.idea.trim() ? next.idea : next.planIdea,
        plan: {
          step: "writing",
          request: action.request,
          made: { ageBand: next.ageBand, pageCount: next.pageCount },
          before: lastPlan(next.plan),
        },
      };
    }
    case "answer":
      return answered(state, action.request, action.answer);
  }
}

/** What the screen saves. Null until a plan is ready and has words. */
export function choicesOf(state: CreateState): DraftChoices | null {
  const { plan, kind, ageBand, pageCount, styleId } = state;
  if (plan.step !== "ready" || !plan.text.trim()) return null;
  return {
    kind,
    idea: state.idea.trim() ? state.idea : state.planIdea,
    storyPlan: plan.text,
    scriptureRef: plan.scriptureRef,
    value: plan.value,
    ageBand,
    pageCount,
    styleId,
  };
}

/**
 * A new version would take the place of words the grown-up wrote. A reopened draft counts, since
 * nothing says what was changed in it. After a failed try the yes was already given.
 */
export function hasOwnWords({ plan }: CreateState): boolean {
  return plan.step === "ready" && !plan.failed && plan.text.trim() !== "" && plan.text !== plan.written;
}

/** The plan was written for another age or length, and the grown-up has not said to keep it. */
export function isOutOfDate(state: CreateState): boolean {
  if (state.plan.step !== "ready") return false;
  const { writtenFor, keptFor } = state.plan;
  const chosen = (made: Made) => made.ageBand === state.ageBand && made.pageCount === state.pageCount;
  return writtenFor !== null && !chosen(writtenFor) && !(keptFor && chosen(keptFor));
}

export function outOfDateNote(made: Made): string {
  return `This plan was written for ${ageLabel(made.ageBand).toLowerCase()} and ${made.pageCount} pages`;
}

/** "Bible story · Luke 15:3-7" or "Character-building · Kindness". Only a Bible story has a passage. */
export function planBadge(plan: ReadyPlan): string {
  if (plan.scriptureRef !== null) return `${KIND_LABELS.bible} · ${plan.scriptureRef}`;
  const value = plan.value ?? "";
  return `${KIND_LABELS.character} · ${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}
