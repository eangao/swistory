import { z } from "zod";
import {
  storyDraftSchemaFor,
  type MethodInput,
  type StoryDraft,
  type StoryKind,
} from "../../contract";
import { storyPrompt } from "../../prompts";
import { isJesus } from "../../styles";
import { adapterMethod, type Adapter } from "../adapter";
import type { Ask } from "./ask";
import { askUntilFits, problemsOf, ROOM, TIME_MS, type Read } from "./fit";
import type { AnthropicModel } from "./models";
import { proveReference } from "./references";
import { withinTime } from "../within-time";

type StoryInput = MethodInput<"story", "writeStory">;

/** The value and the closing verse are a character-building story's alone. */
type StoryAnswer = {
  title: string;
  value?: string;
  characters: StoryDraft["characters"];
  cover: StoryDraft["cover"];
  pages: StoryDraft["pages"];
  closingVerseRef?: string;
  questions: string[];
};

const text = z.string();

const told = {
  title: text,
  characters: z.array(z.object({ name: text, description: text })),
  cover: z.object({ illustrationPrompt: text }),
  pages: z.array(
    z.object({ text, illustrationPrompt: text, tapTarget: z.object({ label: text, object: text }) }),
  ),
  questions: z.array(text),
};

/** A field the kind does not have is not asked for. In the order the story is told. */
function storyShape(kind: StoryKind): z.ZodType<StoryAnswer> {
  const { title, characters, cover, pages, questions } = told;
  return kind === "bible"
    ? z.object({ title, characters, cover, pages, questions })
    : z.object({ title, value: text, characters, cover, pages, closingVerseRef: text, questions });
}

/** The draft of an answer. The kind and the passage are the input's, never the model's. */
function draftOf({ kind, scriptureRef }: StoryInput, answer: StoryAnswer) {
  return {
    ...answer,
    kind,
    scriptureRef,
    value: kind === "character" ? answer.value : null,
    // A blank one is none at all, so that it is named once.
    closingVerseRef: answer.closingVerseRef?.trim() ? answer.closingVerseRef : null,
  };
}

/** Where the list has Jesus, though the family chose that he is not drawn. */
function listedJesus({ kind, jesus }: StoryInput, { characters }: StoryAnswer): string[] {
  if (jesus !== "not-drawn") return [];
  return characters.flatMap(({ name }, index) =>
    isJesus(kind, name)
      ? [`characters.${index}.name: Jesus is not drawn in this book, so he is not in this list, on the cover, or in any scene`]
      : [],
  );
}

/**
 * Everything wrong at once: what the draft's rules say, whether the closing verse is real, and
 * whether Jesus is listed though he is not drawn. That last one alone leaves the story usable, since
 * his picture then shows only his robe: it is asked for again, and the second answer is taken as it is.
 */
async function readStory(input: StoryInput, answer: StoryAnswer): Promise<Read<StoryDraft>> {
  const schema = storyDraftSchemaFor(input);
  const draft = draftOf(input, answer);
  // A list over its limit stops the draft's other rules from running, so a copy with both lists cut
  // is checked too. The set says each thing once.
  const cut = { ...draft, characters: draft.characters.slice(0, 4), questions: draft.questions.slice(0, 5) };
  const problems = [...new Set([...problemsOf(schema, draft), ...problemsOf(schema, cut)])];
  if (draft.closingVerseRef !== null) {
    const proof = await proveReference(draft.closingVerseRef, { closing: true });
    if (proof.found) draft.closingVerseRef = proof.reference;
    else problems.push(`closingVerseRef: ${proof.problem}`);
  }
  return {
    output: problems.length > 0 ? null : schema.parse(draft),
    problems: [...problems, ...listedJesus(input, answer)],
  };
}

/** The whole story book, written from its plan. */
export function createStory(ask: Ask, model: AnthropicModel): Adapter<"story"> {
  return {
    capability: "story",
    provider: "anthropic",
    model,
    writeStory: adapterMethod("story", "writeStory", (input, context) =>
      withinTime(context, TIME_MS.story, (signal) =>
        askUntilFits<StoryAnswer, StoryDraft>(ask, {
          what: "story.writeStory",
          model,
          effort: "high",
          prompt: storyPrompt(input),
          shape: storyShape(input.kind),
          maxTokens: ROOM.story,
          // With this much room the SDK refuses a request that is not streamed.
          stream: true,
          signal,
          read: (answer) => readStory(input, answer),
        }),
      ),
    ),
  };
}
