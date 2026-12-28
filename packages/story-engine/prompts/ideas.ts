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

/** Where an idea may start. Asked for "three ideas" and no more, the model gives nearly the same ones each time. */
const STARTS: Record<StoryKind, readonly string[]> = {
  bible: [
    "Genesis 1 to 11",
    "Abraham, Isaac, and Jacob, in Genesis 12 to 36",
    "Joseph and his brothers, in Genesis 37 to 50",
    "Moses and the way out of Egypt, in Exodus",
    "the years in the desert, in Exodus and Numbers",
    "Joshua and the promised land",
    "Judges or Ruth",
    "Samuel and King Saul, in 1 Samuel",
    "the life of David",
    "King Solomon, in 1 Kings",
    "Elijah, in 1 and 2 Kings",
    "Elisha, in 2 Kings",
    "Ezra, Nehemiah, or Esther",
    "Daniel and his friends",
    "Jonah",
    "the birth and childhood of Jesus",
    "Jesus and the people he called or visited",
    "a parable of Jesus",
    "a healing by Jesus",
    "another wonder that Jesus did",
    "the last week of Jesus, and Easter",
    "Peter and the first church, in Acts 1 to 12",
    "the journeys of Paul, in Acts 13 to 28",
  ],
  character: [
    "kindness",
    "honesty",
    "forgiveness",
    "courage",
    "sharing",
    "thankfulness",
    "patience",
    "obedience",
    "humility",
    "self-control",
    "faithfulness",
    "helping without being asked",
    "saying sorry",
    "welcoming someone new",
    "caring for animals and the earth God made",
    "being content",
    "doing a job well",
    "hope in a hard time",
    "respect for older people",
    "trusting God",
  ],
};

/** Three different places for three ideas to start, by chance. */
export function drawIdeaStarts(kind: StoryKind, random: () => number = Math.random): string[] {
  const left = [...STARTS[kind]];
  return [1, 2, 3].flatMap(() => left.splice(Math.floor(random() * left.length), 1));
}

const system = (task: string, kind: StoryKind) => [ROLE, task, kindRules(kind), WRITING_RULES, TYPED_TEXT_RULE];

/** `starts` come from `drawIdeaStarts`. */
export function ideasPrompt(
  { kind, ageBand, church }: MethodInput<"story_plan", "suggestIdeas">,
  starts: readonly string[],
): Prompt {
  const task = `Suggest three ideas for a ${KIND_NAMES[kind]}, different from one another in people, place, and what happens. Each is one sentence of at most 25 words, the way a parent would type it. ${THREE_ABOUT[kind]} Each idea has its own place to start, given in a list. Do not always take the best known story or the first thing that comes to mind there.`;
  return prompt(system(task, kind), [
    `Where each idea starts:\n${starts.map((start, index) => `${index + 1}. ${start}`).join("\n")}`,
    readerPart(ageBand, { pages: false }),
    churchPart(church),
  ]);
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
