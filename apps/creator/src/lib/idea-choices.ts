import type { StoryKind } from "@swistory/shared/db/values";

export type ChipGroup = "value" | "bibleCharacter" | "mainCharacter" | "place";

/** What the grown-up tapped, one chip a group. */
export type Chips = Partial<Record<ChipGroup, string>>;

/** The fixed lists (the design, section 9). Nothing here is typed, so no safety check runs on it. */
export const CHIP_GROUPS: Record<ChipGroup, { label: string; choices: readonly string[] }> = {
  value: {
    label: "Teach a value",
    choices: ["Kindness", "Honesty", "Forgiveness", "Courage", "Sharing", "Thankfulness", "Patience", "Obedience"],
  },
  bibleCharacter: {
    label: "A Bible character",
    choices: ["Jesus", "David", "Esther", "Daniel", "Ruth", "Noah", "Moses", "Joseph", "Jonah", "Mary"],
  },
  mainCharacter: { label: "Main character", choices: ["An animal", "A child", "Two friends", "A family"] },
  place: { label: "Place", choices: ["A farm", "A village", "A school", "By the sea"] },
};

/** The groups each kind of story shows, in order. */
export const GROUPS_FOR: Record<StoryKind, readonly ChipGroup[]> = {
  bible: ["bibleCharacter", "value"],
  character: ["value", "mainCharacter", "place"],
};
