import type { AgeBand, StoryKind } from "@swistory/shared/db/values";

export const KIND_LABELS: Record<StoryKind, string> = { bible: "Bible story", character: "Character-building" };

/** "3-5" is shown as "Ages 3 to 5". */
export const ageLabel = (band: AgeBand) => `Ages ${band.replace("-", " to ")}`;
