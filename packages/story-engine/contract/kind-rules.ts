import type { StoryKind } from "@swistory/shared/db/values";

export type Told = {
  kind: StoryKind;
  scriptureRef: string | null;
  value: string | null;
  closingVerseRef?: string | null;
};

type Report = { addIssue(issue: { code: "custom"; path: PropertyKey[]; message: string }): void };

export const report = (ctx: Report, path: PropertyKey[], message: string) =>
  ctx.addIssue({ code: "custom", path, message });

/**
 * A Bible story comes from a passage and teaches no named value. A character-building story
 * teaches a value and is never tied to a passage, so it is never shown as a Bible story.
 */
export function checkKind(told: Told, ctx: Report, { written }: { written: boolean }) {
  if (told.kind === "bible") {
    if (told.scriptureRef === null) report(ctx, ["scriptureRef"], "A Bible story has a reference");
    if (told.value !== null) report(ctx, ["value"], "A Bible story has no value");
    return;
  }
  if (told.scriptureRef !== null) report(ctx, ["scriptureRef"], "A character-building story has no passage");
  if (told.value === null) report(ctx, ["value"], "A character-building story has a value");
  // The closing verse comes with the story, so a book not written yet has none.
  if (written && !told.closingVerseRef) {
    report(ctx, ["closingVerseRef"], "A character-building story has a closing verse");
  }
}
