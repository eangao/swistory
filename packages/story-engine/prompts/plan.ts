// The story plan made from a grown-up's idea.
import type { MethodInput } from "../contract";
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

const BIBLE_TASK = `Turn the grown-up's idea into a story plan for a Bible story book. Answer with one "outcome": "ready", "no_match", or "declined". Fields that the outcome does not use are null.

The Bible here is the 66 books that all churches share. A story from any other book is "no_match".

"ready", when the idea fits a passage of the Bible:
- "plan": one paragraph of 60 to 110 words; aim at 85. A writer can follow it and a parent can read it. It says in words which Bible story it is, who is in it, what happens at the start, in the middle, and at the end, and the tone. It keeps everything the grown-up asked for that is true to the passage. Chapter and verse numbers go only in "scriptureRef", never in the plan.
- "scriptureRef": the one real passage it retells, written like "Luke 15:3-7" or "Genesis 7:1-8:22", with the full English name of the book. The passage is one story, short enough to tell in the number of pages given. When a story runs over many chapters, choose the part that tells it. For Noah, that is a part of Genesis 6 to 9.
- "suggestedStyleIds": two different ids from the list given, that suit the story and the age.

"no_match", when what the idea describes is in no passage of the Bible, such as "the time Jesus rode a dragon":
- "nearestRefs": the two nearest real passages, different ones, written the same way. Each is one story a child would enjoy.

"declined", with a "reason", only for:
- cruelty, content meant to frighten, romance, or mocking any faith;
- magic or spells as the thing that solves the problem;
- a story whose point is to teach another religion;
- a Bible passage whose main event is sexual or is sexual violence.
The "reason" is one or two short, kind sentences to the parent. It names no rule, blames no one, and offers a gentler way to go.

Never decline because a passage is hard, because it has violence or death in it, or because the child is young. Plan it gently.`;

const CHARACTER_TASK = `Turn the grown-up's idea into a story plan for a character-building story book. Answer with one "outcome": "ready" or "declined". Fields that the outcome does not use are null.

"ready":
- "plan": one paragraph of 60 to 110 words; aim at 85. A writer can follow it and a parent can read it. It says which value the story teaches, who is in it, what happens at the start, in the middle, and at the end, and the tone. It keeps everything the grown-up asked for that these rules allow. When the idea names a person of the Bible, keep the heart of the idea: the characters remember that person or talk about them, or ask for their prayers where the family's church teaches that.
- "value": the one Christian value it teaches, in one or two words, such as "Honesty".
- "suggestedStyleIds": two different ids from the list given, that suit the story and the age.

"declined", with a "reason", only for:
- cruelty, content meant to frighten, romance, or mocking any faith;
- magic or spells as the thing that solves the problem;
- a story whose point is to teach another religion.
The "reason" is one or two short, kind sentences to the parent. It names no rule, blames no one, and offers a gentler way to go.

Never decline because of a made-up creature, or because a character is of another faith.`;

/** What the grown-up reads when the service itself refuses the idea. */
export const PLAN_REFUSED = `We could not make a story plan from that idea. Please try it in other words, or start from another idea.`;

export function planPrompt(input: MethodInput<"story_plan", "writePlan">): Prompt {
  const { kind, idea, ageBand, pageCount, styleIds, church } = input;
  return prompt(
    [ROLE, kind === "bible" ? BIBLE_TASK : CHARACTER_TASK, kindRules(kind), WRITING_RULES, TYPED_TEXT_RULE],
    [
      typed("idea", idea),
      readerPart(ageBand),
      `The book has ${pageCount} pages.`,
      `The picture styles to choose from: ${styleIds.join(", ")}.`,
      churchPart(church),
    ],
  );
}
