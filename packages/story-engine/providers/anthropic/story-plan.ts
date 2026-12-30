import { z } from "zod";
import {
  CAPABILITY_METHODS,
  storyPlanResultSchema,
  type MethodInput,
  type StoryKind,
  type StoryPlanResult,
} from "../../contract";
import { drawIdeaStarts, ideaPrompt, ideasPrompt, PLAN_REFUSED, planPrompt } from "../../prompts";
import { adapterMethod, type Adapter } from "../adapter";
import type { Ask } from "./ask";
import { askUntilFits, readWith, ROOM, TIME_MS, type Read } from "./fit";
import type { AnthropicModel } from "./models";
import { proveReference } from "./references";
import { withinTime } from "../within-time";

type PlanInput = MethodInput<"story_plan", "writePlan">;

/** Every field of every outcome the kind has. The ones an outcome does not use are null. */
type PlanAnswer = {
  outcome: StoryPlanResult["outcome"];
  plan: string | null;
  scriptureRef?: string | null;
  value?: string | null;
  suggestedStyleIds: string[] | null;
  nearestRefs?: string[] | null;
  reason: string | null;
};

const text = z.string().nullable();

/** A field the kind does not have is not asked for. */
function planShape({ kind, styleIds }: PlanInput): z.ZodType<PlanAnswer> {
  const suggestedStyleIds = z.array(z.enum(styleIds)).nullable();
  return kind === "bible"
    ? z.object({
        outcome: z.enum(["ready", "no_match", "declined"]),
        plan: text,
        scriptureRef: text,
        suggestedStyleIds,
        nearestRefs: z.array(z.string()).nullable(),
        reason: text,
      })
    : z.object({
        outcome: z.enum(["ready", "declined"]),
        plan: text,
        value: text,
        suggestedStyleIds,
        reason: text,
      });
}

/** The fields of the outcome answered, for the contract to check. */
function pickFields(kind: StoryKind, answer: PlanAnswer) {
  const { outcome, plan, scriptureRef, value, suggestedStyleIds, nearestRefs, reason } = answer;
  if (outcome === "declined") return { outcome, reason };
  if (outcome === "no_match") return { outcome, nearestRefs };
  // One the kind needs and that did not come is blank, not null: the contract then names that very
  // field, and not the pair, half of which the model was never asked for.
  return {
    outcome,
    plan,
    scriptureRef: kind === "bible" ? (scriptureRef ?? "") : null,
    value: kind === "character" ? (value ?? "") : null,
    suggestedStyleIds,
  };
}

/** Puts each reference in its tidy form. One that is not real stays as it came, with its problem. */
async function proveReferences(result: StoryPlanResult): Promise<Read<StoryPlanResult>> {
  const problems: string[] = [];
  async function prove(place: string, reference: string): Promise<string> {
    const proof = await proveReference(reference);
    if (proof.found) return proof.reference;
    problems.push(`${place}: ${proof.problem}`);
    return reference;
  }

  if (result.outcome === "ready" && result.scriptureRef !== null) {
    const scriptureRef = await prove("scriptureRef", result.scriptureRef);
    return { output: { ...result, scriptureRef }, problems };
  }
  if (result.outcome === "no_match") {
    const [first, second] = result.nearestRefs;
    const nearestRefs: [string, string] = [
      await prove("nearestRefs.0", first),
      await prove("nearestRefs.1", second),
    ];
    return { output: { ...result, nearestRefs }, problems };
  }
  return { output: result, problems };
}

async function readPlan(kind: StoryKind, answer: PlanAnswer): Promise<Read<StoryPlanResult>> {
  const fitted = readWith(storyPlanResultSchema, pickFields(kind, answer));
  return fitted.output === null ? fitted : proveReferences(fitted.output);
}

/** The story plan, and the two helpers that suggest an idea for one. */
export function createStoryPlan(ask: Ask, model: AnthropicModel): Adapter<"story_plan"> {
  const { suggestIdeas, ideaFromChoices } = CAPABILITY_METHODS.story_plan;
  return {
    capability: "story_plan",
    provider: "anthropic",
    model,
    writePlan: adapterMethod("story_plan", "writePlan", (input, context) =>
      withinTime(context, TIME_MS.other, (signal) =>
        askUntilFits<PlanAnswer, StoryPlanResult>(ask, {
          what: "story_plan.writePlan",
          model,
          effort: "medium",
          prompt: planPrompt(input),
          shape: planShape(input),
          maxTokens: ROOM.other,
          signal,
          read: (answer) => readPlan(input.kind, answer),
          // What the service will not look at is most often what should be declined anyway.
          refused: () => ({ outcome: "declined", reason: PLAN_REFUSED }),
        }),
      ),
    ),
    suggestIdeas: adapterMethod("story_plan", "suggestIdeas", (input, context) =>
      withinTime(context, TIME_MS.other, (signal) =>
        askUntilFits(ask, {
          what: "story_plan.suggestIdeas",
          model,
          effort: "low",
          prompt: ideasPrompt(input, drawIdeaStarts(input.kind)),
          shape: z.object({ ideas: z.array(z.string()) }),
          maxTokens: ROOM.other,
          signal,
          read: (answer) => readWith(suggestIdeas.output, answer),
        }),
      ),
    ),
    ideaFromChoices: adapterMethod("story_plan", "ideaFromChoices", (input, context) =>
      withinTime(context, TIME_MS.other, (signal) =>
        askUntilFits(ask, {
          what: "story_plan.ideaFromChoices",
          model,
          effort: "low",
          prompt: ideaPrompt(input),
          shape: z.object({ idea: z.string() }),
          maxTokens: ROOM.other,
          signal,
          read: (answer) => readWith(ideaFromChoices.output, answer),
        }),
      ),
    ),
  };
}
