"use server";

import { z } from "zod";
import { CAPABILITY_METHODS } from "@swistory/story-engine/contract";
import type { PlanAnswer } from "@/lib/create-state";
import { CHIP_GROUPS, GROUPS_FOR, type ChipGroup, type Chips } from "@/lib/idea-choices";
import { errorCodes, requireAccount } from "./gate";
import { ideaFromChipsFor, ideasFor, writePlanFor } from "./plan";

// What the Create screen's buttons call: the gate, the input check, and the work in plain
// functions beside this file.

const { suggestIdeas: ideasMethod, writePlan } = CAPABILITY_METHODS.story_plan;

const planSchema = writePlan.input.omit({ styleIds: true }).extend({ bookId: z.uuid().nullable() });
const helperSchema = ideasMethod.input;

/** A chip is one of its group's fixed choices, so nothing typed gets through here unchecked. */
const chip = (group: ChipGroup) => z.enum(CHIP_GROUPS[group].choices).optional();
const chipsSchema = helperSchema
  .extend({
    chips: z.strictObject({
      value: chip("value"),
      bibleCharacter: chip("bibleCharacter"),
      mainCharacter: chip("mainCharacter"),
      place: chip("place"),
    }),
  })
  .refine(({ kind, chips }) => {
    const tapped = Object.entries(chips).filter(([, choice]) => choice !== undefined);
    return tapped.length > 0 && tapped.every(([group]) => GROUPS_FOR[kind].includes(group as ChipGroup));
  });

export type IdeasAnswer = { status: "ready"; ideas: string[] } | { status: "error" };
export type IdeaAnswer = { status: "ready"; idea: string } | { status: "error" };
type Helper = z.input<typeof helperSchema>;

export async function writeStoryPlan(input: z.input<typeof planSchema>): Promise<PlanAnswer> {
  const account = await requireAccount();
  const asked = planSchema.safeParse(input);
  if (!asked.success) return { status: "error", otherVersion: null };
  return writePlanFor(account, asked.data);
}

export async function suggestIdeas(input: Helper): Promise<IdeasAnswer> {
  const account = await requireAccount();
  const asked = helperSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  try {
    return { status: "ready", ideas: await ideasFor(account, asked.data) };
  } catch (error) {
    console.error("Suggesting ideas failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}

export async function writeIdeaFromChips(input: Helper & { chips: Chips }): Promise<IdeaAnswer> {
  const account = await requireAccount();
  const asked = chipsSchema.safeParse(input);
  if (!asked.success) return { status: "error" };
  try {
    return { status: "ready", idea: await ideaFromChipsFor(account, asked.data) };
  } catch (error) {
    console.error("Writing an idea failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}
