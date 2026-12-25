export type Choice = { id: string; name: string; description: string };

// A section of Settings is hidden while its list is empty, and only what is in a list can be saved.

/** The read-aloud voices. Roadmap item 12 adds its lines here. */
export const VOICE_CHOICES: readonly Choice[] = [];

/** How Jesus is pictured. Roadmap item 11 adds its lines here. */
export const JESUS_CHOICES: readonly Choice[] = [];
