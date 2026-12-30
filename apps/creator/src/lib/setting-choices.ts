import type { JesusDepiction } from "@swistory/shared/db/values";

export type Choice<Id extends string = string> = { id: Id; name: string; description: string };

// A section of Settings is hidden while its list is empty, and only what is in a list can be saved.

/** The read-aloud voices. Roadmap item 12 adds its lines here. */
export const VOICE_CHOICES: readonly Choice[] = [];

/** How Jesus is pictured. */
export const JESUS_CHOICES: readonly Choice<JesusDepiction>[] = [
  { id: "face", name: "With a kind face", description: "You see his face, gentle and warm." },
  { id: "no-face", name: "Without his face", description: "He is seen from behind, from far away, or in soft light." },
  { id: "not-drawn", name: "Not drawn", description: "The pictures show the people around him, or the place." },
];
