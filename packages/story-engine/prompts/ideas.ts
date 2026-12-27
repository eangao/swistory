// The idea helpers: three to pick from, or one from the choices tapped.
import type { MethodInput, StoryKind } from "../contract";
import {
  churchPart,
  kindRules,
  prompt,
  readerPart,
  ROLE,
  typed,
  TYPED_TEXT_RULE,
  WRITING_RULES,
  type Prompt,
} from "./shared";

const KIND_NAMES: Record<StoryKind, string> = { bible: "Bible story book", character: "character-building story book" };

/** The Bible that the lookup has. */
const BIBLE_BOOKS = "Choose only from the 66 books of the Bible that all churches share.";

const THREE_ABOUT: Record<StoryKind, string> = {
  bible: `Each is about a real story of the Bible, told as the Bible tells it. ${BIBLE_BOOKS}`,
  character: "Each teaches one Christian value through something a child could meet.",
};

const ONE_ABOUT: Record<StoryKind, string> = {
  bible:
    `It is about a real story of the Bible, told as the Bible tells it. ${BIBLE_BOOKS} When no story of the Bible fits every choice, keep the Bible character and use what fits.`,
  character: "It teaches one Christian value through something a child could meet.",
};

const system = (task: string, kind: StoryKind) => [ROLE, task, kindRules(kind), WRITING_RULES, TYPED_TEXT_RULE];

export function ideasPrompt({ kind, ageBand, church }: MethodInput<"story_plan", "suggestIdeas">): Prompt {
  const task = `Suggest three ideas for a ${KIND_NAMES[kind]}, different from one another in people, place, and what happens. Each is one sentence of at most 25 words, the way a parent would type it. ${THREE_ABOUT[kind]}`;
  return prompt(system(task, kind), [readerPart(ageBand, { pages: false }), churchPart(church)]);
}

export function ideaPrompt(input: MethodInput<"story_plan", "ideaFromChoices">): Prompt {
  const { kind, ageBand, value, bibleCharacter, mainCharacter, place, church } = input;
  const task = `Write one idea for a ${KIND_NAMES[kind]} from the choices the grown-up made. It is one sentence of at most 25 words, the way a parent would type it, and it uses every choice given. ${ONE_ABOUT[kind]}`;
  const choices = [
    ["Value", value],
    ["Bible character", bibleCharacter],
    ["Main character", mainCharacter],
    ["Place", place],
  ]
    .filter(([, choice]) => choice !== undefined)
    .map(([name, choice]) => `${name}: ${choice}`);
  return prompt(system(task, kind), [
    typed("choices", choices.join("\n")),
    readerPart(ageBand, { pages: false }),
    churchPart(church),
  ]);
}
