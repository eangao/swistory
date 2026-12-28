// The whole story book, written from its plan.
import type { MethodInput, StoryKind } from "../contract";
import {
  churchPart,
  kindRules,
  passagePart,
  prompt,
  readerPart,
  ROLE,
  typed,
  TYPED_TEXT_RULE,
  WRITING_RULES,
  type Prompt,
} from "./shared";

const SOURCE: Record<StoryKind, string> = {
  bible:
    "Write the story from the words of the passage given, not from memory. Where the plan and the passage differ, follow the passage.",
  character: "Teach the value the plan names.",
};

const CLOTHES: Record<StoryKind, string> = {
  bible: " The clothes are of the time and place of the passage.",
  character: "",
};

const END_PAGE: Record<StoryKind, string> = {
  bible: "",
  character: `
- "value": the value the plan names, in one or two words.
- "closingVerseRef": the reference of a real Bible verse that speaks of that value: one verse, or up to three next to each other, written like "Ephesians 4:32". Only the reference, never its words.`,
};

const task = (kind: StoryKind) => `Write the whole story book from the story plan.

${SOURCE[kind]}

- "title": a few words.
- "characters": one to four, the ones the pictures show most. Each has a "name" and a "description" of 20 to 35 words for the artist: age, build, hair, skin, clothes, and one thing that sets them apart.${CLOTHES[kind]}
- "cover": an "illustrationPrompt" with one clear moment of the story, and calm open space for a title.
- "pages": exactly the number of pages given, in order. Together they tell the whole story, and each page moves it on. Each page has:
  - "text": the words of the page.
  - "illustrationPrompt": the scene in 25 to 45 words: who is in it, by name, what they do, where they are, and the mood. No art style, and no letters or words in the picture.
  - "tapTarget": one thing in that scene for a child to tap. "object" says what it is and where it is in the picture. "label" is what the child is shown, at most four words.
- "questions": the Talk about it questions a parent can ask after the story. Aim at three; never more than five. Use the child's words, and ask nothing that has only yes or no for an answer.${END_PAGE[kind]}

The plan was checked before it came to you, so always write the story. If something in the plan is not fit for a child, leave it out quietly and tell the rest.`;

export function storyPrompt(input: MethodInput<"story", "writeStory">): Prompt {
  const { kind, plan, ageBand, pageCount, scriptureRef, passageText, church } = input;
  // The contract gives a Bible story both, and a character-building one neither.
  const passage = scriptureRef !== null && passageText !== null ? passagePart(scriptureRef, passageText) : [];
  return prompt(
    [ROLE, task(kind), kindRules(kind), WRITING_RULES, TYPED_TEXT_RULE],
    [
      typed("plan", plan),
      ...passage,
      readerPart(ageBand),
      `The book has exactly ${pageCount} pages.`,
      churchPart(church),
    ],
  );
}
