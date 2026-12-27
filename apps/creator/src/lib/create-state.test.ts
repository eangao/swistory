import { PICTURE_STYLES } from "@swistory/shared/db/values";
import {
  choicesOf,
  createReducer,
  firstState,
  hasOwnWords,
  isOutOfDate,
  NOT_FOR_A_BOOK,
  outOfDateNote,
  PLAN_MAX,
  planBadge,
  type CreateAction,
  type CreateState,
  type OpenDraft,
  type PlanAnswer,
  type ReadyPlan,
} from "./create-state";

const NIV = { name: "NIV", bible: "World English Bible" };

const ready = {
  status: "ready",
  plan: "A shepherd looks for one lost sheep.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  suggestedStyleIds: ["paper-cutout", "clay-3d"],
  otherVersion: null,
} satisfies PlanAnswer;

const draft: OpenDraft = {
  id: "book-1",
  choices: {
    kind: "character",
    idea: "Sharing a lunch",
    storyPlan: "Two friends share one lunch.",
    scriptureRef: null,
    value: "sharing",
    ageBand: "9-12",
    pageCount: 14,
    styleId: "pencil-sketch",
  },
  otherVersion: NIV,
};

const after = (state: CreateState, ...actions: CreateAction[]) => actions.reduce(createReducer, state);
const answer = (request: number, value: PlanAnswer): CreateAction => ({ type: "answer", request, answer: value });

/** An idea typed, a plan asked for. */
const writing = () => after(firstState(null), { type: "idea", idea: "The lost sheep" }, { type: "write", request: 1 });
const planned = () => after(writing(), answer(1, ready));

function readyPlan(state: CreateState): ReadyPlan {
  if (state.plan.step !== "ready") throw new Error(`The plan is ${state.plan.step}`);
  return state.plan;
}

describe("the screen when it opens", () => {
  it("opens a new story on a Bible story, ages 6 to 8, 6 pages, and no plan", () => {
    expect(firstState(null)).toEqual({
      kind: "bible",
      idea: "",
      planIdea: "",
      ageBand: "6-8",
      pageCount: 6,
      styleId: PICTURE_STYLES[0]!.id,
      styleChosen: false,
      otherVersion: null,
      plan: { step: "hidden" },
    });
  });

  it("opens a draft with everything that was saved, its plan ready", () => {
    expect(firstState(draft)).toEqual({
      kind: "character",
      idea: "Sharing a lunch",
      planIdea: "Sharing a lunch",
      ageBand: "9-12",
      pageCount: 14,
      styleId: "pencil-sketch",
      styleChosen: true,
      otherVersion: NIV,
      plan: {
        step: "ready",
        text: "Two friends share one lunch.",
        scriptureRef: null,
        value: "sharing",
        suggested: [],
        written: null,
        writtenFor: null,
        keptFor: null,
        failed: false,
      },
    });
  });
});

describe("changing the kind of story", () => {
  const plans: [string, CreateState][] = [
    ["being written", writing()],
    ["ready", planned()],
    ["without a matching passage", after(writing(), answer(1, { status: "no_match", passages: [], otherVersion: NIV }))],
    ["without its passage", after(writing(), answer(1, { status: "no_passage", reason: "too_long", otherVersion: NIV }))],
    ["declined", after(writing(), answer(1, { status: "declined", reason: "No.", otherVersion: NIV }))],
    ["in error", after(writing(), answer(1, { status: "error", otherVersion: null }))],
  ];

  it.each(plans)("removes a plan that is %s and keeps the idea", (_, state) => {
    const changed = after(state, { type: "kind", kind: "character" });
    expect(changed.kind).toBe("character");
    expect(changed.plan).toEqual({ step: "hidden" });
    expect(changed.idea).toBe("The lost sheep");
    expect(changed.otherVersion).toBeNull();
  });

  it("changes nothing when the same kind is tapped", () => {
    const state = planned();
    expect(createReducer(state, { type: "kind", kind: "bible" })).toBe(state);
  });
});

describe("changing the age or the length", () => {
  it.each<CreateAction>([
    { type: "age", ageBand: "3-5" },
    { type: "length", pageCount: 10 },
  ])("keeps the plan and marks it out of date ($type)", (change) => {
    const before = planned();
    const changed = after(before, change);
    expect(changed.plan).toEqual(before.plan);
    expect(isOutOfDate(before)).toBe(false);
    expect(isOutOfDate(changed)).toBe(true);
  });

  it("does not change the length with the age", () => {
    expect(after(firstState(null), { type: "age", ageBand: "9-12" }).pageCount).toBe(6);
  });

  it("drops the note when the first choice comes back", () => {
    const state = after(planned(), { type: "age", ageBand: "3-5" }, { type: "age", ageBand: "6-8" });
    expect(isOutOfDate(state)).toBe(false);
  });

  it("drops the note on Keep this plan, until another change", () => {
    const kept = after(planned(), { type: "age", ageBand: "3-5" }, { type: "keep" });
    expect(isOutOfDate(kept)).toBe(false);
    expect(isOutOfDate(after(kept, { type: "length", pageCount: 14 }))).toBe(true);
    expect(isOutOfDate(after(kept, { type: "age", ageBand: "9-12" }))).toBe(true);
  });

  it("never marks a reopened draft, which does not know what it was written for", () => {
    const state = after(firstState(draft), { type: "age", ageBand: "3-5" }, { type: "length", pageCount: 6 });
    expect(isOutOfDate(state)).toBe(false);
  });

  it("has no note to keep when there is no plan", () => {
    const state = firstState(null);
    expect(createReducer(state, { type: "keep" })).toBe(state);
    expect(isOutOfDate(state)).toBe(false);
  });
});

describe("changing the idea or the style", () => {
  it("leaves the plan as it is", () => {
    const before = planned();
    const changed = after(before, { type: "idea", idea: "Noah's boat" }, { type: "style", styleId: "flat-pastel" });
    expect(changed.plan).toEqual(before.plan);
    expect(choicesOf(changed)).toMatchObject({ idea: "Noah's boat", styleId: "flat-pastel" });
  });

  it("saves the idea the plan was asked from when the box is emptied letter by letter", () => {
    const idea = "The lost sheep";
    let state = planned();
    for (let length = idea.length - 1; length >= 0; length -= 1) {
      state = after(state, { type: "idea", idea: idea.slice(0, length) });
      expect(choicesOf(state)?.idea).toBe(length > 0 ? idea.slice(0, length) : idea);
    }
    expect(state.idea).toBe("");
    expect(state.planIdea).toBe(idea);
  });

  it("counts a box of spaces as empty", () => {
    const state = after(planned(), { type: "idea", idea: "   " });
    expect(choicesOf(state)?.idea).toBe("The lost sheep");
  });

  it("saves a reopened draft's own idea when the box is emptied", () => {
    const state = after(firstState(draft), { type: "idea", idea: "" });
    expect(choicesOf(state)?.idea).toBe("Sharing a lunch");
  });
});

describe("changing the plan's words", () => {
  it(`cuts them at ${PLAN_MAX} characters`, () => {
    const state = after(planned(), { type: "plan", text: "a".repeat(PLAN_MAX + 20) });
    expect(readyPlan(state).text).toHaveLength(PLAN_MAX);
    expect(PLAN_MAX).toBe(1500);
  });

  it("has nothing to save when every word is gone", () => {
    const state = after(planned(), { type: "plan", text: " \n " });
    expect(readyPlan(state).text).toBe(" \n ");
    expect(choicesOf(state)).toBeNull();
  });

  it("clears the message of a failed try", () => {
    const failed = after(planned(), { type: "write", request: 2 }, answer(2, { status: "error", otherVersion: null }));
    expect(readyPlan(after(failed, { type: "plan", text: "New words." })).failed).toBe(false);
  });

  it("does nothing when there is no plan", () => {
    const state = firstState(null);
    expect(createReducer(state, { type: "plan", text: "Words" })).toBe(state);
  });
});

describe("what there is to save", () => {
  it("is nothing until a plan is ready", () => {
    expect(choicesOf(firstState(null))).toBeNull();
    expect(choicesOf(writing())).toBeNull();
  });

  it("is every choice with the plan's words and reference", () => {
    expect(choicesOf(planned())).toEqual({
      kind: "bible",
      idea: "The lost sheep",
      storyPlan: "A shepherd looks for one lost sheep.",
      scriptureRef: "Luke 15:3-7",
      value: null,
      ageBand: "6-8",
      pageCount: 6,
      styleId: "paper-cutout",
    });
  });
});

describe("asking for a plan", () => {
  it("remembers the age and length of that moment, and no plan before it", () => {
    expect(writing().plan).toEqual({ step: "writing", request: 1, made: { ageBand: "6-8", pageCount: 6 }, before: null });
  });

  it("can set the idea in the same step, as a tapped passage does", () => {
    const state = after(planned(), { type: "write", request: 2, idea: "The story in Matthew 21:1-11" });
    expect(state.idea).toBe("The story in Matthew 21:1-11");
    expect(state.planIdea).toBe("The story in Matthew 21:1-11");
    expect(state.plan).toMatchObject({ step: "writing", request: 2 });
  });

  it("takes the idea it was asked from only when it is asked, not as the box is typed in", () => {
    const state = after(planned(), { type: "idea", idea: "Noah's boat" });
    expect(state.planIdea).toBe("The lost sheep");
    expect(after(state, { type: "write", request: 2 }).planIdea).toBe("Noah's boat");
  });

  it("keeps the earlier idea when the box is blank", () => {
    const state = after(planned(), { type: "idea", idea: " " }, { type: "write", request: 2 });
    expect(state.planIdea).toBe("The lost sheep");
  });

  it("can change the kind in the same step, and forgets the other kind's plan", () => {
    const state = after(planned(), { type: "write", request: 2, kind: "character" });
    expect(state.kind).toBe("character");
    expect(state.idea).toBe("The lost sheep");
    expect(state.plan).toMatchObject({ step: "writing", before: null });
    const failed = after(state, answer(2, { status: "error", otherVersion: null }));
    expect(failed.plan).toEqual({ step: "error" });
  });

  it("drops an answer to an older request", () => {
    const state = after(writing(), { type: "write", request: 2 });
    expect(createReducer(state, answer(1, ready))).toBe(state);
  });

  it("drops an answer that arrives after the kind was changed", () => {
    const state = after(writing(), { type: "kind", kind: "character" });
    expect(createReducer(state, answer(1, ready))).toBe(state);
  });

  it("drops an answer when the plan it asked for is already there", () => {
    const state = planned();
    expect(createReducer(state, answer(1, { status: "error", otherVersion: null }))).toBe(state);
  });

  it("marks the plan out of date when the age changed while it was written", () => {
    const state = after(writing(), { type: "age", ageBand: "3-5" }, answer(1, ready));
    expect(readyPlan(state).writtenFor).toEqual({ ageBand: "6-8", pageCount: 6 });
    expect(isOutOfDate(state)).toBe(true);
  });
});

describe("the answer", () => {
  it("shows the plan, selects the first suggested style, and suggests both", () => {
    const state = planned();
    expect(state.styleId).toBe("paper-cutout");
    expect(state.styleChosen).toBe(false);
    expect(state.plan).toEqual({
      step: "ready",
      text: "A shepherd looks for one lost sheep.",
      scriptureRef: "Luke 15:3-7",
      value: null,
      suggested: ["paper-cutout", "clay-3d"],
      written: ready.plan,
      writtenFor: { ageBand: "6-8", pageCount: 6 },
      keptFor: null,
      failed: false,
    });
  });

  it("keeps the style the grown-up tapped, even the one already selected", () => {
    const state = after(
      firstState(null),
      { type: "style", styleId: PICTURE_STYLES[0]!.id },
      { type: "idea", idea: "The lost sheep" },
      { type: "write", request: 1 },
      answer(1, ready),
    );
    expect(state.styleId).toBe(PICTURE_STYLES[0]!.id);
    expect(readyPlan(state).suggested).toEqual(["paper-cutout", "clay-3d"]);
  });

  it("keeps a reopened draft's style when a new plan arrives", () => {
    const state = after(firstState(draft), { type: "write", request: 1 }, answer(1, ready));
    expect(state.styleId).toBe("pencil-sketch");
  });

  const passages = [{ reference: "Matthew 21:1-11", firstWords: "When they came near..." }];

  it.each<[PlanAnswer, CreateState["plan"]]>([
    [
      { status: "no_match", passages, otherVersion: NIV },
      { step: "no_match", passages },
    ],
    [
      { status: "no_passage", reason: "not_found", otherVersion: NIV },
      { step: "no_passage", reason: "not_found" },
    ],
    [
      { status: "declined", reason: NOT_FOR_A_BOOK, otherVersion: NIV },
      { step: "declined", reason: NOT_FOR_A_BOOK },
    ],
  ])("shows $status in place of the plan, even of an earlier one", (value, plan) => {
    const state = after(planned(), { type: "write", request: 2 }, answer(2, value));
    expect(state.plan).toEqual(plan);
    expect(state.otherVersion).toEqual(NIV);
  });

  it("brings the last plan back under the error when another version fails", () => {
    const before = after(planned(), { type: "plan", text: "My own words." });
    const state = after(before, { type: "write", request: 2 }, answer(2, { status: "error", otherVersion: null }));
    expect(state.plan).toEqual({ ...readyPlan(before), failed: true });
  });

  it("brings it back after a second ask on top of the first", () => {
    const state = after(
      planned(),
      { type: "write", request: 2 },
      { type: "write", request: 3 },
      answer(3, { status: "error", otherVersion: null }),
    );
    expect(readyPlan(state).failed).toBe(true);
  });

  it("shows the error alone when there was no plan", () => {
    const state = after(writing(), answer(1, { status: "error", otherVersion: null }));
    expect(state.plan).toEqual({ step: "error" });
  });

  it("notes the other version, and an error leaves the note as it was", () => {
    const noted = after(writing(), answer(1, { ...ready, otherVersion: NIV }));
    expect(noted.otherVersion).toEqual(NIV);
    const failed = after(noted, { type: "write", request: 2 }, answer(2, { status: "error", otherVersion: null }));
    expect(failed.otherVersion).toEqual(NIV);
    const clean = after(noted, { type: "write", request: 2 }, answer(2, ready));
    expect(clean.otherVersion).toBeNull();
  });
});

describe("trying a different idea", () => {
  it("removes the message and keeps the idea", () => {
    const state = after(
      writing(),
      answer(1, { status: "declined", reason: "No.", otherVersion: null }),
      { type: "clear" },
    );
    expect(state.plan).toEqual({ step: "hidden" });
    expect(state.idea).toBe("The lost sheep");
  });
});

describe("the words about a plan", () => {
  it("says who and how long it was written for", () => {
    expect(outOfDateNote({ ageBand: "3-5", pageCount: 6 })).toBe("This plan was written for ages 3 to 5 and 6 pages");
  });

  it("badges a Bible story with its passage", () => {
    expect(planBadge(readyPlan(planned()))).toBe("Bible story · Luke 15:3-7");
  });

  it("badges a character-building story with its value, never as a Bible story", () => {
    expect(planBadge(readyPlan(firstState(draft)))).toBe("Character-building · Sharing");
  });

  it("has words for an idea no book can be made from", () => {
    expect(NOT_FOR_A_BOOK).toBe("That idea is not one we can make into a children's book. Try a different one.");
  });
});

describe("whether a new version would lose the grown-up's own words", () => {
  const edited = (text: string) => after(planned(), { type: "plan", text });

  it("is so once the plan differs from what was written", () => {
    expect(hasOwnWords(planned())).toBe(false);
    expect(hasOwnWords(edited("My own plan."))).toBe(true);
    expect(hasOwnWords(after(edited("My own plan."), { type: "plan", text: ready.plan }))).toBe(false);
  });

  it("is not so for an emptied plan, or with no plan", () => {
    expect(hasOwnWords(edited("  "))).toBe(false);
    expect(hasOwnWords(writing())).toBe(false);
  });

  it("is so for a reopened draft, since nothing says what was changed", () => {
    expect(hasOwnWords(firstState(draft))).toBe(true);
  });

  it("is not asked twice: trying again after a failure goes on from the yes", () => {
    const failed = after(
      edited("My own plan."),
      { type: "write", request: 2 },
      answer(2, { status: "error", otherVersion: null }),
    );
    expect(readyPlan(failed).text).toBe("My own plan.");
    expect(hasOwnWords(failed)).toBe(false);
    expect(hasOwnWords(after(failed, { type: "plan", text: "Other words." }))).toBe(true);
  });
});
