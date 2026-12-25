import type { AgeBand, StoryKind, Translation } from "@swistory/shared/db/values";

export const KIND_LABELS: Record<StoryKind, string> = { bible: "Bible story", character: "Character-building" };

export const TRANSLATION_LABELS: Record<Translation, string> = { web: "World English Bible", kjv: "King James Version" };

/** "3-5" is shown as "Ages 3 to 5". */
export const ageLabel = (band: AgeBand) => `Ages ${band.replace("-", " to ")}`;
