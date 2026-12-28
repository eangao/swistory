// What a Bible story added to its passage, for the parent to check. It writes no story.
import type { MethodInput } from "../contract";
import { pagesPart, passagePart, prompt, TYPED_TEXT_RULE, type Prompt } from "./shared";

const TASK = `You compare a Bible story written for a child with the passage it retells, so that the parent sees what was added. Compare it only with the words of the passage given, not with what you remember.

Write a note for something on a page that the passage does not say and that changes what it means: an event, a saying, a person, a reason, or a teaching that was added or changed.

Not a note:
- simpler words for the child's age;
- a hard event told softly;
- a detail that was left out;
- linking words;
- a plain description of what the passage says.

Each note has a "pageNumber", counted from 1 as the pages are marked, and a "note": one plain sentence that says what was added, so that the parent can check it against the passage beside it. Never quote a verse.

An empty list of "notes" is a good answer, and the most common one. Do not look for something to say.`;

export function faithfulnessPrompt(input: MethodInput<"faithfulness", "check">): Prompt {
  const { scriptureRef, passageText, pages } = input;
  return prompt([TASK, TYPED_TEXT_RULE], [...passagePart(scriptureRef, passageText), ...pagesPart(pages)]);
}
