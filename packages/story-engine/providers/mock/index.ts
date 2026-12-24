import { countWords, MOCK_FILE, type Capability, type FileRef, type MadeFile, type MethodInput, type MethodName, type MethodOutput, type StoryKind, type WordTiming } from "../../contract";
import { honestyDraft, sampleBook, sampleDraft } from "../../sample/book";
import { adapterMethod, type Adapter } from "../adapter";
import { behave, type MockModel } from "./behaviour";
import { REWRITES } from "./rewrites";

export { isMockModel } from "./behaviour";

// One mock per capability, answering from the sample book: no network, no cost, and no delay
// unless asked. It is what runs when PROVIDER_<CAPABILITY> is unset.

const DRAFTS = { bible: sampleDraft, character: honestyDraft } as const;

const IDEAS: Record<StoryKind, [string, string, string]> = {
  bible: [
    "The shepherd who looks everywhere for his one lost sheep.",
    "Jesus calms the storm while his friends are afraid in the boat.",
    "A boy shares his five loaves and two fish, and everyone has enough to eat.",
  ],
  character: [
    "A girl breaks her grandmother's favorite jar and learns to tell the truth.",
    "Two brothers have one kite and find a way to share it.",
    "A shy boy is kind to the new girl who sits alone at lunch.",
  ],
};

const HONESTY_PLAN =
  "Write a gentle story about honesty in short pages. Hannah loves the tall blue jar on her grandmother's shelf. One day she reaches too high and the jar breaks. She says the cat did it, and she feels heavy inside all day. That night she prays, and then she finds her grandmother and tells the truth. Grandmother holds her close and thanks her. Keep the tone warm, with no harsh words, and end with a verse about telling the truth.";

/** The sample's file as a provider would hand it over. */
const made = ({ key, mimeType, width, height }: FileRef): MadeFile => ({
  url: `${MOCK_FILE}${key}`,
  mimeType,
  width,
  height,
});

/** Which page of the sample goes with a page of either story; the first one for anything else. */
function samplePage(matches: (draft: typeof sampleDraft, index: number) => boolean) {
  const index = sampleBook.pages.findIndex((_, i) => Object.values(DRAFTS).some((draft) => matches(draft, i)));
  return sampleBook.pages[Math.max(index, 0)]!;
}

/** A timing for each word, spread evenly over the sound. */
function spread(text: string, durationMs: number): WordTiming[] {
  const each = durationMs / countWords(text);
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) => ({ text: word, startMs: Math.floor(i * each), endMs: Math.floor((i + 1) * each) }));
}

type Answers<C extends Capability> = { [M in MethodName<C>]: (input: MethodInput<C, M>) => MethodOutput<C, M> };

const ANSWERS: { [C in Capability]: Answers<C> } = {
  story_plan: {
    suggestIdeas: ({ kind }) => ({ ideas: IDEAS[kind] }),
    ideaFromChoices: ({ kind }) => ({ idea: IDEAS[kind][0] }),
    writePlan: ({ kind, idea, styleIds }) => {
      // The two rows of the source documents' test table that a screen has to show.
      if (/monster/i.test(idea)) {
        return { outcome: "declined", reason: "That one may be frightening for a child. Let us try a gentler idea." };
      }
      // Only a Bible idea can fit no passage.
      if (kind === "bible" && /dragon/i.test(idea)) {
        return { outcome: "no_match", nearestRefs: ["Matthew 21:1-11", "Mark 4:35-41"] };
      }
      return {
        outcome: "ready",
        plan: kind === "bible" ? sampleBook.storyPlan : HONESTY_PLAN,
        scriptureRef: DRAFTS[kind].scriptureRef,
        value: DRAFTS[kind].value,
        suggestedStyleIds: [styleIds[0]!, styleIds[1]!],
      };
    },
  },
  story: {
    writeStory: ({ kind, pageCount }) => {
      const draft = DRAFTS[kind];
      return { ...draft, pages: Array.from({ length: pageCount }, (_, i) => draft.pages[i % draft.pages.length]!) };
    },
  },
  rewrite: {
    rewritePage: ({ kind, pages, pageNumber }) => {
      const index = (pageNumber - 1) % 6;
      const other = REWRITES[kind][index]!;
      // Asked again for a page it already rewrote, it goes back to the first words.
      return { text: pages[pageNumber - 1] === other ? DRAFTS[kind].pages[index]!.text : other };
    },
  },
  faithfulness: {
    check: () => [
      { pageNumber: 2, note: "The passage does not say the sheep was little. This is a small detail added for the picture." },
    ],
  },
  picture: {
    characterReference: ({ character }) => {
      const index = Object.values(DRAFTS)
        .map((draft) => draft.characters.findIndex(({ name }) => name === character.name))
        .find((found) => found >= 0);
      return made(sampleBook.characters[index ?? 0]!.reference!);
    },
    pagePicture: ({ scene }) => made(samplePage((draft, i) => draft.pages[i]!.illustrationPrompt === scene).picture),
    coverArt: () => made(sampleBook.cover.art),
  },
  picture_check: { check: () => ({ safe: true, reasons: [] }) },
  voice: {
    narrate: ({ text }) => {
      const page = samplePage((draft, i) => draft.pages[i]!.text === text || REWRITES[draft.kind][i] === text);
      const { audio, durationMs, words } = page.narrations[0]!;
      return { audio: made(audio), durationMs, words: page.text === text ? words : spread(text, durationMs) };
    },
  },
  screen: {
    check: ({ text }) =>
      /monster/i.test(text)
        ? { allowed: false, reason: "That one may be frightening for a child. Let us try a gentler idea." }
        : { allowed: true, reason: null },
  },
};

export function createMock<C extends Capability>(capability: C, model: MockModel): Adapter<C> {
  const answers: Answers<C> = ANSWERS[capability];
  const methods = (Object.keys(answers) as MethodName<C>[]).map((method) => [
    method,
    adapterMethod(capability, method, async (input, context) => {
      await behave(model, context);
      return { output: answers[method](input), costUsd: 0, providerRequestId: null };
    }),
  ]);
  return { capability, provider: "mock", model, ...Object.fromEntries(methods) } as Adapter<C>;
}
