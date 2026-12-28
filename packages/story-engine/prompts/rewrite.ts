// New words for one page.
import type { MethodInput, StoryKind } from "../contract";
import {
  churchPart,
  kindRules,
  pagesPart,
  prompt,
  readerPart,
  ROLE,
  TYPED_TEXT_RULE,
  WRITING_RULES,
  type Prompt,
} from "./shared";

const KEEP: Record<StoryKind, string> = {
  bible: "Add nothing to what the page tells of the passage.",
  character: "Keep what the characters choose and do.",
};

export function rewritePrompt(input: MethodInput<"rewrite", "rewritePage">): Prompt {
  const { kind, ageBand, pages, pageNumber, church } = input;
  const task = `Rewrite the words of one page of a story book. Tell the same event in different words, at a like length, so that it still fits the page before it and the page after it. Keep the names. ${KEEP[kind]} Answer with the new "text" of that page only.`;
  return prompt(
    [ROLE, task, kindRules(kind), WRITING_RULES, TYPED_TEXT_RULE],
    [...pagesPart(pages), `Rewrite page ${pageNumber}.`, readerPart(ageBand), churchPart(church)],
  );
}
