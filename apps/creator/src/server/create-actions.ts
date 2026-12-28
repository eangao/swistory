"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { bookChoicesSchema, CAPABILITY_METHODS } from "@swistory/story-engine/contract";
import { PLAN_MAX, type DraftChoices, type PlanAnswer } from "@/lib/create-state";
import { CHIP_GROUPS, GROUPS_FOR, type ChipGroup, type Chips } from "@/lib/idea-choices";
import { removeDraft, saveChoices, startDraft, type DeleteAnswer, type SaveAnswer, type StartAnswer } from "./drafts";
import { errorCodes, requireAccount } from "./gate";
import { goTo } from "./go-to";
import { ideaFromChipsFor, ideasFor, writePlanFor } from "./plan";

// What the Create screen's buttons call: the gate, the input check, and the work in plain
// functions beside this file.

const { suggestIdeas: ideasMethod, writePlan } = CAPABILITY_METHODS.story_plan;

// The styles and the church are not the browser's to send: the church is the account's setting.
const planSchema = writePlan.input.omit({ styleIds: true, church: true }).extend({ bookId: z.uuid().nullable() });
const helperSchema = ideasMethod.input.omit({ church: true });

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

/** The shape of what the screen saves. Whether it makes sense as a book is checked with the save. */
const { shape } = bookChoicesSchema;
const choicesSchema = z.object({
  kind: shape.kind,
  idea: shape.idea,
  storyPlan: shape.storyPlan.max(PLAN_MAX),
  scriptureRef: shape.scriptureRef,
  value: shape.value,
  ageBand: shape.ageBand,
  pageCount: shape.pageCount,
  styleId: shape.styleId,
});
const saveSchema = z.object({ bookId: z.uuid().nullable(), choices: choicesSchema });
const startSchema = z.object({ bookId: z.uuid(), choices: choicesSchema });
const deleteSchema = z.object({ bookId: z.uuid() });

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

export async function saveDraft(input: { bookId: string | null; choices: DraftChoices }): Promise<SaveAnswer> {
  const account = await requireAccount();
  const asked = saveSchema.safeParse(input);
  if (!asked.success) return { status: "error" };

  const saved = await saveChoices(account, asked.data.bookId, asked.data.choices);
  if (saved.status !== "saved") return saved;
  // My books shows the draft's idea, and the browser keeps a page it has shown.
  revalidatePath("/books");
  return { status: "saved", bookId: saved.bookId };
}

export async function startStoryBook(input: { bookId: string; choices: DraftChoices }): Promise<StartAnswer> {
  const account = await requireAccount();
  const asked = startSchema.safeParse(input);
  if (!asked.success) return { status: "error" };

  const answer = await startDraft(account, asked.data.bookId, asked.data.choices);
  // A start saves first, so My books may be out of date. Not for a book that started or went
  // elsewhere: revalidating draws this page again, which would send it away before it can say so.
  if ("goTo" in answer || (answer.status !== "started" && answer.status !== "gone")) revalidatePath("/books");
  if ("goTo" in answer) goTo(answer.goTo);
  return answer;
}

export async function deleteDraft(input: { bookId: string }): Promise<DeleteAnswer> {
  const account = await requireAccount();
  const asked = deleteSchema.safeParse(input);
  if (!asked.success) return { status: "error" };

  const answer = await removeDraft(account, asked.data.bookId);
  if (answer.status === "deleted") revalidatePath("/books");
  return answer;
}
