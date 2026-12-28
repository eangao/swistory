import type { z } from "zod";
import type { MethodInput } from "../../contract";
import { drawIdeaStarts, ideaPrompt, ideasPrompt, PLAN_REFUSED, planPrompt } from "../../prompts";
import type { AskReply } from "./ask";
import { createStoryPlan } from "./story-plan";
import { playing, recorded } from "./testing";

const MODEL = "claude-opus-5-6";

const bible: MethodInput<"story_plan", "writePlan"> = {
  kind: "bible",
  idea: "the lost sheep",
  ageBand: "3-5",
  pageCount: 6,
  styleIds: ["soft-watercolor", "classic-storybook", "flat-pastel"],
};
const character: typeof bible = {
  ...bible,
  kind: "character",
  idea: "a boy who breaks a flower pot",
  styleIds: ["crayon-drawing", "flat-pastel"],
};

const refused: AskReply = {
  ending: "refused",
  usage: { inputTokens: 1_000_000, outputTokens: 0 },
  model: MODEL,
  requestId: "req_refused",
};

/** A recorded answer with some fields changed. */
function changed(name: string, fields: Record<string, unknown>): AskReply {
  const reply = recorded(name);
  if (reply.ending !== "answered") throw new Error(`${name} has no answer`);
  return { ...reply, answer: { ...(reply.answer as object), ...fields } };
}

function plan(input: typeof bible, ...replies: AskReply[]) {
  const ask = playing(...replies);
  return { ask, result: createStoryPlan(ask, MODEL).writePlan(input, {}) };
}

/** The fields of the shape a request asked for. */
const fieldsOf = (shape: z.ZodType) => Object.keys((shape as z.ZodObject).shape);

const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");

describe("writePlan", () => {
  it("a Bible plan comes with its passage, no value, and two styles", async () => {
    const { answer } = recorded("plan-bible") as { answer: { plan: string } };
    const { ask, result } = plan(bible, recorded("plan-bible"));

    expect((await result).output).toEqual({
      outcome: "ready",
      plan: answer.plan,
      scriptureRef: "Luke 15:3-7",
      value: null,
      suggestedStyleIds: ["soft-watercolor", "classic-storybook"],
    });
    const { system, message } = planPrompt(bible);
    expect(ask.requests).toHaveLength(1);
    expect(ask.requests[0]).toMatchObject({
      model: MODEL,
      effort: "medium",
      system,
      messages: [{ role: "user", text: message }],
      maxTokens: 16_000,
    });
  });

  it("a Bible plan is asked for with no value, and with only the styles given", async () => {
    const { ask, result } = plan(bible, recorded("plan-bible"));
    await result;

    const { shape } = ask.requests[0]!;
    expect(fieldsOf(shape)).toEqual([
      "outcome",
      "plan",
      "scriptureRef",
      "suggestedStyleIds",
      "nearestRefs",
      "reason",
    ]);
    const { answer } = recorded("plan-bible") as { answer: object };
    expect(shape.safeParse(answer).success).toBe(true);
    // A real style, but not one of those given.
    expect(shape.safeParse({ ...answer, suggestedStyleIds: ["soft-watercolor", "clay-3d"] }).success).toBe(false);
  });

  it("a character-building plan comes with its value and no passage", async () => {
    const { ask, result } = plan(character, recorded("plan-character"));

    expect((await result).output).toMatchObject({
      outcome: "ready",
      scriptureRef: null,
      value: "Honesty",
      suggestedStyleIds: ["crayon-drawing", "flat-pastel"],
    });
    const { shape } = ask.requests[0]!;
    expect(fieldsOf(shape)).toEqual(["outcome", "plan", "value", "suggestedStyleIds", "reason"]);
    const { answer } = recorded("plan-character") as { answer: object };
    expect(shape.safeParse({ ...answer, outcome: "no_match" }).success).toBe(false);
  });

  it("an idea in no passage gets the two nearest, in their tidy form", async () => {
    const { ask, result } = plan(bible, recorded("plan-no-match"));

    expect((await result).output).toEqual({
      outcome: "no_match",
      nearestRefs: ["Matthew 21:1-11", "Daniel 6:10-23"],
    });
    expect(ask.requests).toHaveLength(1);
  });

  it("an idea that is not fit is declined with the reason", async () => {
    const { result } = plan(bible, recorded("plan-declined"));

    expect((await result).output).toEqual({
      outcome: "declined",
      reason: expect.stringContaining("A story about someone who was afraid"),
    });
  });

  it("a refusal by the service is declined in our own words, with its cost", async () => {
    const { ask, result } = plan(bible, refused);

    expect(await result).toEqual({
      output: { outcome: "declined", reason: PLAN_REFUSED },
      costUsd: 4,
      providerRequestId: "req_refused",
    });
    expect(ask.requests).toHaveLength(1);
  });
});

describe("a passage that is not real", () => {
  it.each(["plan-bible", "plan-bible-unreal"])("is only in its field, not in the words of the plan (%s)", (name) => {
    const { answer } = recorded(name) as { answer: { plan: string } };
    expect(answer.plan).not.toMatch(/\d+:\d+/);
  });

  it("is asked for again, and the second answer is used", async () => {
    const { ask, result } = plan(bible, recorded("plan-bible-unreal"), recorded("plan-bible"));

    const { output, providerRequestId } = await result;
    expect(output).toMatchObject({ outcome: "ready", scriptureRef: "Luke 15:3-7" });
    expect(providerRequestId).toBe("req_recorded_plan_bible");
    expect(ask.requests).toHaveLength(2);
    expect(ask.requests[1]!.messages[2]).toMatchObject({
      text: expect.stringContaining("\n- scriptureRef: no such verse\n"),
    });
  });

  it("goes through as it is when it comes twice", async () => {
    const { ask, result } = plan(bible, recorded("plan-bible-unreal"), recorded("plan-bible-unreal"));

    expect((await result).output).toMatchObject({ outcome: "ready", scriptureRef: "Luke 15:33-37" });
    expect(ask.requests).toHaveLength(2);
  });

  it("among the nearest is the same: asked for again, then through", async () => {
    const unreal = changed("plan-no-match", { nearestRefs: ["matthew 21:1-11", "Daniel 99:1"] });

    const once = plan(bible, unreal, recorded("plan-no-match"));
    expect((await once.result).output).toMatchObject({ nearestRefs: ["Matthew 21:1-11", "Daniel 6:10-23"] });
    expect(once.ask.requests[1]!.messages[2]).toMatchObject({
      text: expect.stringContaining("\n- nearestRefs.1: no such verse\n"),
    });

    const twice = plan(bible, unreal, unreal);
    expect((await twice.result).output).toMatchObject({ nearestRefs: ["Matthew 21:1-11", "Daniel 99:1"] });
    expect(twice.ask.requests).toHaveLength(2);
  });
});

describe("a plan that does not fit", () => {
  it.each<[string, typeof bible, string, Record<string, unknown>, string]>([
    ["of 40 words", bible, "plan-bible", { plan: words(40) }, "plan"],
    [
      "with the same style twice",
      bible,
      "plan-bible",
      { suggestedStyleIds: ["flat-pastel", "flat-pastel"] },
      "suggestedStyleIds",
    ],
    ["with no passage", bible, "plan-bible", { scriptureRef: null }, "scriptureRef"],
    ["with no value", character, "plan-character", { value: null }, "value"],
  ])("%s is asked for again, then is invalid_output", async (_, input, name, fields, place) => {
    const misfit = changed(name, fields);
    const { ask, result } = plan(input, misfit, misfit);

    await expect(result).rejects.toMatchObject({
      code: "invalid_output",
      message: expect.stringContaining(`does not fit at ${place},`),
    });
    expect(ask.requests).toHaveLength(2);
    expect(ask.requests[1]!.messages[2]).toMatchObject({ text: expect.stringContaining(`\n- ${place}: `) });
  });
});

describe("suggestIdeas", () => {
  const input = { kind: "bible", ageBand: "3-5" } as const;
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("another press starts from other places", async () => {
    const ask = playing(recorded("ideas"), recorded("ideas"));
    const plans = createStoryPlan(ask, MODEL);
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    await plans.suggestIdeas(input, {});
    random.mockReturnValue(0.99);
    await plans.suggestIdeas(input, {});

    expect(ask.requests[1]!.messages).not.toEqual(ask.requests[0]!.messages);
  });

  it("gives three, at low effort", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const ask = playing(recorded("ideas"));
    const { output } = await createStoryPlan(ask, MODEL).suggestIdeas(input, {});

    expect(output).toEqual((recorded("ideas") as { answer: unknown }).answer);
    expect(output.ideas).toHaveLength(3);
    const { system, message } = ideasPrompt(input, drawIdeaStarts("bible"));
    expect(ask.requests).toHaveLength(1);
    expect(ask.requests[0]).toMatchObject({ effort: "low", system, messages: [{ role: "user", text: message }] });
  });

  it("two ideas are asked for again", async () => {
    const ask = playing(changed("ideas", { ideas: ["One idea", "Another idea"] }), recorded("ideas"));
    const { output } = await createStoryPlan(ask, MODEL).suggestIdeas(input, {});

    expect(output.ideas).toHaveLength(3);
    expect(ask.requests).toHaveLength(2);
    expect(ask.requests[1]!.messages[2]).toMatchObject({ text: expect.stringContaining("\n- ideas: ") });
  });

  it("a refusal is provider_refused", async () => {
    await expect(createStoryPlan(playing(refused), MODEL).suggestIdeas(input, {})).rejects.toMatchObject({
      code: "provider_refused",
    });
  });
});

describe("ideaFromChoices", () => {
  const input = { kind: "character", ageBand: "3-5", value: "Honesty", mainCharacter: "A lamb" } as const;

  it("gives one, at low effort", async () => {
    const ask = playing(recorded("idea"));
    const { output } = await createStoryPlan(ask, MODEL).ideaFromChoices(input, {});

    expect(output).toEqual((recorded("idea") as { answer: unknown }).answer);
    const { system, message } = ideaPrompt(input);
    expect(ask.requests).toHaveLength(1);
    expect(ask.requests[0]).toMatchObject({ effort: "low", system, messages: [{ role: "user", text: message }] });
  });

  it("a refusal is provider_refused", async () => {
    await expect(createStoryPlan(playing(refused), MODEL).ideaFromChoices(input, {})).rejects.toMatchObject({
      code: "provider_refused",
    });
  });
});
