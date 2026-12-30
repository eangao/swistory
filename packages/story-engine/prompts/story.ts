// The whole story book, written from its plan.
import type { JesusDepiction, MethodInput, StoryKind } from "../contract";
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

type StoryInput = MethodInput<"story", "writeStory">;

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

// Without his own name in the list and the scenes, the pictures cannot follow the family's choice.
const HIS_NAME = `Where Jesus is one of the "characters" or is in a scene, he is called "Jesus" there, never only a title such as "the Teacher". The words of the pages may call him what fits.`;

const JESUS: Record<StoryKind, Record<JesusDepiction, string>> = {
  bible: {
    face: HIS_NAME,
    "no-face": `${HIS_NAME} His face is never shown in this book. His "description" says nothing of his face, his beard, or his eyes, and what sets him apart is in his clothes or build. Every scene he is in, the cover's too, places him from behind or far away.`,
    "not-drawn": `Jesus is not drawn in this book. He is not in the "characters" list, on the cover, or in any scene, by any name or title. Where the passage has him, the scene shows those around him and what they see or do, or only the place, and does not mention him. The words of the pages still tell what he said and did. Where he is alone in the passage, the scenes show the place.`,
  },
  character: {
    face: `Where a scene has Jesus in it, as in a picture on a wall or a play, he is shown with respect.`,
    "no-face": `Where a scene has Jesus in it, as in a picture on a wall or a play, he is seen from behind or far away, and nothing is said of his face.`,
    "not-drawn": `No scene has Jesus in it, also not as a picture on a wall or in a play. The words of the pages may still speak of him.`,
  },
};

// The list needs at least one. Kept out of the pages, since a Bible story gets no new people.
const NOBODY_LEFT = `
- Where these rules leave nobody for the list, as where only God acts in the passage, it holds whoever else the passage names, or a person who looks on and does nothing the passage does not say. Such a person is only in the pictures: the words of the pages never mention them.`;

function sceneRules({ kind, jesus = "face", church }: StoryInput): string {
  const isBible = kind === "bible";
  const fitting =
    church === undefined ? "it is only what nearly all churches share" : "it is right for the family's church";
  return `Rules for the scenes, which are every "illustrationPrompt", the cover's too, and for the "characters" list:
- God the Father is never a figure in a scene, and never in the "characters" list. Where he speaks or acts, the scene shows warm light, or the people looking up.
- A religious object or sign, such as a crucifix, a statue, or a halo, is named in a scene only where ${isBible ? "the passage has it, or where " : ""}the story needs it and ${fitting}.${isBible ? " This is about the pictures only: the words are still told as the passage says." : ""}
- ${JESUS[kind][jesus]}${isBible ? NOBODY_LEFT : " A child who is only called Jesus is a character like any other."}`;
}

export function storyPrompt(input: StoryInput): Prompt {
  const { kind, plan, ageBand, pageCount, scriptureRef, passageText, church } = input;
  // The contract gives a Bible story both, and a character-building one neither.
  const passage = scriptureRef !== null && passageText !== null ? passagePart(scriptureRef, passageText) : [];
  return prompt(
    [ROLE, task(kind), sceneRules(input), kindRules(kind), WRITING_RULES, TYPED_TEXT_RULE],
    [
      typed("plan", plan),
      ...passage,
      readerPart(ageBand),
      `The book has exactly ${pageCount} pages.`,
      churchPart(church),
    ],
  );
}
