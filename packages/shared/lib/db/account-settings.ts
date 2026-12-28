import { z } from "zod";
import { translation } from "./values";

/** The most characters of a church's name, as a grown-up types it. */
export const CHURCH_MAX = 80;

/**
 * What `accounts.settings` holds. Every field has a default, so an empty column reads as a full
 * set and a new setting needs no migration. Roadmap item 3 owns the Settings screen and may add
 * fields; the choices for how Jesus is pictured come with item 11 (null means not chosen).
 */
export const accountSettingsSchema = z.object({
  voiceId: z.string().min(1).default("sample"),
  translation: translation.default("web"),
  jesusDepiction: z.string().min(1).nullable().default(null),
  movement: z.boolean().default(true),
  tapSounds: z.boolean().default(true),
  autoPageTurn: z.boolean().default(false),
  /** The family's church, in the grown-up's words. Null: only what all churches share. */
  church: z.string().trim().min(1).max(CHURCH_MAX).nullable().default(null),
});

export type AccountSettings = z.infer<typeof accountSettingsSchema>;
