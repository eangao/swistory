import { z } from "zod";

// Every list of fixed values, once (the book contract design, section 5). The tables hold them as
// text with a check made from these lists (schema/columns.ts), and the contract in
// @swistory/story-engine imports them. Safe in a browser bundle: Zod and nothing else.

export const storyKind = z.enum(["bible", "character"]);
export type StoryKind = z.infer<typeof storyKind>;

export const bookState = z.enum(["draft", "making", "failed", "in_review", "approved"]);
export type BookState = z.infer<typeof bookState>;

/** A page's picture, the cover's art, and a character's reference. `blocked`: the safety check refused it. */
export const pictureState = z.enum(["waiting", "making", "ready", "failed", "blocked"]);
export type PictureState = z.infer<typeof pictureState>;

/** Nothing sets `public` before the public library (roadmap item 18). */
export const visibility = z.enum(["only_me", "private_link", "public"]);
export type Visibility = z.infer<typeof visibility>;

export const ageBand = z.enum(["3-5", "6-8", "9-12"]);
export type AgeBand = z.infer<typeof ageBand>;

/** How many story pages a book can have. The cover and the end page are extra. */
export const PAGE_COUNTS = [6, 10, 14] as const;
export const pageCount = z.literal(PAGE_COUNTS);
export type PageCount = z.infer<typeof pageCount>;

export const pictureStyle = z.enum([
  "soft-watercolor",
  "classic-storybook",
  "bright-cartoon",
  "paper-cutout",
  "crayon-drawing",
  "clay-3d",
  "flat-pastel",
  "pencil-sketch",
]);
export type PictureStyle = z.infer<typeof pictureStyle>;

const PICTURE_STYLE_NAMES: Record<PictureStyle, string> = {
  "soft-watercolor": "Soft watercolor",
  "classic-storybook": "Classic storybook",
  "bright-cartoon": "Bright cartoon",
  "paper-cutout": "Paper cut-out",
  "crayon-drawing": "Crayon drawing",
  "clay-3d": "Clay 3D",
  "flat-pastel": "Flat pastel",
  "pencil-sketch": "Pencil sketch",
};

/** The styles in the order they are shown, with the name a person reads. */
export const PICTURE_STYLES: readonly { id: PictureStyle; name: string }[] = pictureStyle.options.map((id) => ({
  id,
  name: PICTURE_STYLE_NAMES[id],
}));

/** How Jesus is shown in a family's pictures. Where none is chosen, it is with a kind face. */
export const jesusDepiction = z.enum(["face", "no-face", "not-drawn"]);
export type JesusDepiction = z.infer<typeof jesusDepiction>;

/** World English Bible and King James Version, both in the public domain. */
export const translation = z.enum(["web", "kjv"]);
export type Translation = z.infer<typeof translation>;

export const language = z.enum(["en"]);
export type Language = z.infer<typeof language>;

export const titlePosition = z.enum(["top", "bottom"]);
export type TitlePosition = z.infer<typeof titlePosition>;

export const capability = z.enum([
  "story_plan",
  "story",
  "rewrite",
  "faithfulness",
  "picture",
  "picture_check",
  "voice",
  "screen",
]);
export type Capability = z.infer<typeof capability>;

/** What a job makes. `book` is the full run; the others are the single actions on a made book. */
export const jobKind = z.enum(["book", "page_picture", "page_words", "characters", "cover", "narration"]);
export type JobKind = z.infer<typeof jobKind>;

export const jobState = z.enum(["queued", "running", "done", "failed", "cancelled"]);
export type JobState = z.infer<typeof jobState>;

export const stageKind = z.enum(["story", "characters", "pictures", "cover", "voice"]);
export type StageKind = z.infer<typeof stageKind>;

export const stageStatus = z.enum(["pending", "running", "done", "failed", "skipped"]);
export type StageStatus = z.infer<typeof stageStatus>;

export const providerCallStatus = z.enum(["running", "done", "failed"]);
export type ProviderCallStatus = z.infer<typeof providerCallStatus>;

/** The two kinds are never converted into each other. */
export const creditKind = z.enum(["picture", "video"]);
export type CreditKind = z.infer<typeof creditKind>;

/** `free` is the grant for the free first book. */
export const ledgerKind = z.enum(["purchase", "debit", "refund", "free", "adjustment"]);
export type LedgerKind = z.infer<typeof ledgerKind>;

export const priceKind = z.enum(["pack", "cost", "allowance", "cap"]);
export type PriceKind = z.infer<typeof priceKind>;

export const orderStatus = z.enum(["pending", "paid", "failed", "expired", "refunded"]);
export type OrderStatus = z.infer<typeof orderStatus>;

export const consentDocument = z.enum(["terms", "privacy"]);
export type ConsentDocument = z.infer<typeof consentDocument>;
