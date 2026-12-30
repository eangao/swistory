import { CHURCH_MAX } from "@swistory/shared/db/account-settings";
import {
  ageBand,
  jesusDepiction,
  language,
  pageCount,
  pictureStyle,
  storyKind,
  titlePosition,
  type Capability,
} from "@swistory/shared/db/values";
import { z } from "zod";
import {
  characterDescription,
  characterName,
  durationMs,
  faithfulnessNoteSchema,
  voiceId,
  wordTimingsSchema,
} from "./book";
import { storyDraftSchema } from "./draft";
import { mimeType, SIZED_TOGETHER, sizedTogether } from "./file";
import { report } from "./kind-rules";
import { countWords, filled, MAX_CHARACTERS, reference, value } from "./text";

// What goes into and comes out of every provider method (the design, section 8). The adapter types,
// the mocks, and the recorded call are all made from CAPABILITY_METHODS, so this is the one place
// a method is described.

/** The start of a made file's address when it is one of the sample book's: `mock:sample/cover.png`. */
export const MOCK_FILE = "mock:";

const size = z.number().int().positive().nullable();

/** What a provider made: an address to fetch it from. `readMadeFile` returns its bytes. */
export const madeFileSchema = z
  .object({
    url: z.string().regex(/^(https:\/\/\S+|mock:sample\/\S+)$/, "Not the address of a made file"),
    mimeType,
    width: size,
    height: size,
  })
  .refine(sizedTogether, SIZED_TOGETHER);
export type MadeFile = z.infer<typeof madeFileSchema>;

/** A picture given to a provider. The caller gets the address from the file store's `urlFor`. */
export const inputFileSchema = z.object({ url: z.string().min(1), mimeType });
export type InputFile = z.infer<typeof inputFileSchema>;

/** A character's picture, with who it is. Left out, it is a character of the book. */
export const namedPictureSchema = inputFileSchema.extend({
  name: characterName.optional(),
  description: characterDescription.optional(),
});
export type NamedPicture = z.infer<typeof namedPictureSchema>;

const idea = filled(MAX_CHARACTERS.idea);
const scene = filled(MAX_CHARACTERS.illustrationPrompt);
const passageText = filled(50_000);
const pageTexts = z.array(filled(MAX_CHARACTERS.pageText)).min(1);
const reason = filled(500);
/** The family's church as the grown-up wrote it. Left out means shared by all churches. */
const church = filled(CHURCH_MAX).optional();
/** The family's choice of how Jesus is shown. Left out means `face`. */
const jesus = jesusDepiction.optional();

const drawnScene = z.object({
  scene,
  styleId: pictureStyle,
  ageBand,
  references: z.array(namedPictureSchema),
  kind: storyKind.optional(),
  jesus,
});

const twoStyles = z
  .tuple([pictureStyle, pictureStyle])
  .refine(([first, second]) => first !== second, "Two different styles");

/** What `writePlan` answers. Only references: whether one is real is the lookup's to say. */
export const storyPlanResultSchema = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      plan: filled(MAX_CHARACTERS.storyPlan).refine((plan) => {
        const words = countWords(plan);
        return words >= 60 && words <= 110;
      }, "A plan is 60 to 110 words"),
      scriptureRef: reference.nullable(),
      value: value.nullable(),
      suggestedStyleIds: twoStyles,
    })
    .refine((plan) => (plan.scriptureRef === null) !== (plan.value === null), {
      path: ["scriptureRef"],
      message: "A plan has a reference or a value, never both",
    }),
  /** A Bible idea that fits no real passage, with the two nearest to offer. */
  z.object({ outcome: z.literal("no_match"), nearestRefs: z.tuple([reference, reference]) }),
  z.object({ outcome: z.literal("declined"), reason }),
]);
export type StoryPlanResult = z.infer<typeof storyPlanResultSchema>;

export const CAPABILITY_METHODS = {
  story_plan: {
    suggestIdeas: {
      input: z.object({ kind: storyKind, ageBand, church }),
      output: z.object({ ideas: z.tuple([idea, idea, idea]) }),
    },
    ideaFromChoices: {
      input: z.object({
        kind: storyKind,
        ageBand,
        value: value.optional(),
        bibleCharacter: filled(MAX_CHARACTERS.characterName).optional(),
        mainCharacter: filled(MAX_CHARACTERS.characterName).optional(),
        place: filled(MAX_CHARACTERS.characterName).optional(),
        church,
      }),
      output: z.object({ idea }),
    },
    writePlan: {
      input: z.object({
        kind: storyKind,
        idea,
        ageBand,
        pageCount,
        styleIds: z.array(pictureStyle).min(2),
        church,
      }),
      output: storyPlanResultSchema,
    },
  },
  story: {
    writeStory: {
      input: z
        .object({
          kind: storyKind,
          plan: filled(MAX_CHARACTERS.storyPlan),
          ageBand,
          pageCount,
          scriptureRef: reference.nullable(),
          /** The passage's words, from the lookup. */
          passageText: passageText.nullable(),
          church,
          jesus,
        })
        .superRefine((story, ctx) => {
          for (const field of ["scriptureRef", "passageText"] as const) {
            if (story.kind === "bible" && story[field] === null) report(ctx, [field], "A Bible story has its passage");
            if (story.kind === "character" && story[field] !== null) {
              report(ctx, [field], "A character-building story has no passage");
            }
          }
        }),
      output: storyDraftSchema,
    },
  },
  rewrite: {
    rewritePage: {
      input: z
        .object({ kind: storyKind, ageBand, pages: pageTexts, pageNumber: z.number().int().min(1), church })
        .refine(({ pages, pageNumber }) => pageNumber <= pages.length, {
          path: ["pageNumber"],
          message: "The book has no such page",
        }),
      output: z.object({ text: filled(MAX_CHARACTERS.pageText) }),
    },
  },
  faithfulness: {
    check: {
      input: z.object({ scriptureRef: reference, passageText, pages: pageTexts }),
      output: z.array(faithfulnessNoteSchema),
    },
  },
  picture: {
    characterReference: {
      input: z.object({
        character: z.object({ name: characterName, description: characterDescription }),
        styleId: pictureStyle,
        kind: storyKind.optional(),
        jesus,
      }),
      output: madeFileSchema,
    },
    pagePicture: {
      input: drawnScene,
      output: madeFileSchema,
    },
    coverArt: {
      input: drawnScene.extend({ titlePosition }),
      output: madeFileSchema,
    },
  },
  picture_check: {
    check: {
      input: z.object({ picture: inputFileSchema }),
      output: z.object({ safe: z.boolean(), reasons: z.array(reason) }),
    },
  },
  voice: {
    narrate: {
      input: z.object({ text: filled(MAX_CHARACTERS.pageText), voiceId, language }),
      output: z.object({ audio: madeFileSchema, durationMs, words: wordTimingsSchema }),
    },
  },
  screen: {
    check: {
      input: z.object({ text: z.string().max(MAX_CHARACTERS.storyPlan) }),
      output: z.object({ allowed: z.boolean(), reason: reason.nullable() }),
    },
  },
} satisfies Record<Capability, Record<string, { input: z.ZodType; output: z.ZodType }>>;

type Methods = typeof CAPABILITY_METHODS;
export type MethodName<C extends Capability> = Extract<keyof Methods[C], string>;
type Schemas<C extends Capability, M extends MethodName<C>> = Methods[C][M] extends {
  input: infer I extends z.ZodType;
  output: infer O extends z.ZodType;
}
  ? { input: z.infer<I>; output: z.infer<O> }
  : never;
export type MethodInput<C extends Capability, M extends MethodName<C>> = Schemas<C, M>["input"];
export type MethodOutput<C extends Capability, M extends MethodName<C>> = Schemas<C, M>["output"];
