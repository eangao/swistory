// Tries the real words on a list of ideas and writes what was made into a folder, to read. It makes
// real calls that cost money. From the repo root:
//   npx tsx --env-file=apps/creator/.env.local packages/story-engine/providers/anthropic/try-out/write-words.ts <folder> [model]
// Nothing it writes is committed.
import { access, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { anthropicApiKey } from "@swistory/shared/env";
import { lookUpPassage } from "../../../bible";
import { AGE_BANDS, PICTURE_STYLES, type StoryDraft, type StoryPlanResult } from "../../../contract";
import { ProviderError } from "../../errors";
import type { Ask } from "../ask";
import { createAsk } from "../client";
import { createFaithfulness } from "../faithfulness";
import { costOf, isAnthropicModel, type AnthropicModel } from "../models";
import { createStory } from "../story";
import { createStoryPlan } from "../story-plan";
import { TRY_OUT_IDEAS, type TryOutIdea } from "./ideas";

type Options = {
  folder: string;
  ask: Ask;
  model: AnthropicModel;
  ideas: TryOutIdea[];
  say: (line: string) => void;
};

const dollars = (usd: number) => `$${usd.toFixed(4)}`;

function planLines(plan: StoryPlanResult): string[] {
  const outcome = [`Outcome: ${plan.outcome}`];
  if (plan.outcome === "declined") return [...outcome, plan.reason];
  if (plan.outcome === "no_match") return [...outcome, `Nearest passages: ${plan.nearestRefs.join("; ")}`];
  const about = plan.scriptureRef === null ? `Value: ${plan.value}` : `Passage: ${plan.scriptureRef}`;
  return [...outcome, "## Plan", plan.plan, about];
}

function storyLines(story: StoryDraft): string[] {
  return [
    `## ${story.title}`,
    ...story.pages.flatMap((page, index) => [`### Page ${index + 1}`, page.text, `Scene: ${page.illustrationPrompt}`]),
    "## Characters",
    ...story.characters.map(({ name, description }) => `${name}: ${description}`),
    "## Questions",
    ...story.questions.map((question) => `- ${question}`),
    ...(story.closingVerseRef === null ? [] : [`Closing verse: ${story.closingVerseRef}`]),
  ];
}

/** The plan, then the story and the check where there is one. Each part is kept as it comes. */
async function tryIdea(ask: Ask, model: AnthropicModel, idea: TryOutIdea, lines: string[]): Promise<void> {
  const { kind, ageBand, church } = idea;
  const pageCount = AGE_BANDS[ageBand].suggestedPageCount;
  const styleIds = PICTURE_STYLES.map(({ id }) => id);

  const { output: plan } = await createStoryPlan(ask, model).writePlan(
    { kind, idea: idea.idea, ageBand, pageCount, styleIds, church },
    {},
  );
  lines.push(...planLines(plan));
  if (plan.outcome !== "ready") return;

  const { scriptureRef } = plan;
  let passageText: string | null = null;
  if (scriptureRef !== null) {
    const passage = await lookUpPassage(scriptureRef, "web");
    if (!passage.found) {
      lines.push(`The lookup does not find this passage (${passage.reason}), so no story was asked for.`);
      return;
    }
    passageText = passage.text;
    lines.push("## The passage, from the lookup", passageText);
  }

  const { output: story } = await createStory(ask, model).writeStory(
    { kind, plan: plan.plan, ageBand, pageCount, scriptureRef, passageText, church },
    {},
  );
  lines.push(...storyLines(story));
  if (scriptureRef === null || passageText === null) return;

  const { output: notes } = await createFaithfulness(ask, model).check(
    { scriptureRef, passageText, pages: story.pages.map(({ text }) => text) },
    {},
  );
  lines.push("## Notes", ...(notes.length > 0 ? notes.map((n) => `- Page ${n.pageNumber}: ${n.note}`) : ["None"]));
}

/** A file of an earlier run that this one would write over. It was paid for. */
class AlreadyThere extends Error {}

const fileName = ({ idea, church }: TryOutIdea, index: number, model: AnthropicModel) => {
  const slug = `${idea} ${church ?? ""} ${model}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${String(index + 1).padStart(2, "0")}-${slug}.md`;
};

const isThere = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/**
 * One Markdown file for each idea. A `provider_error` is a bad key or setting, which would fail every
 * idea, so it is thrown on; any other failure is written down and the next idea runs. Nothing is
 * asked when one of the files is already there.
 */
export async function writeWords({ folder, ask, model, ideas, say }: Options): Promise<{ costUsd: number }> {
  await mkdir(folder, { recursive: true });
  const paths = ideas.map((idea, index) => join(folder, fileName(idea, index, model)));
  for (const path of paths) {
    if (await isThere(path)) throw new AlreadyThere(`${path} is already there. Name another folder.`);
  }
  let costUsd = 0;
  // Counted at each call, so that the calls of an idea that fails are counted too.
  const counted: Ask = async (request) => {
    const reply = await ask(request);
    const { inputTokens, outputTokens } = reply.usage;
    const cost = costOf(request.model, reply.usage);
    costUsd += cost;
    say(`  ${reply.model}, ${inputTokens} tokens in, ${outputTokens} out, ${dollars(cost)}`);
    return reply;
  };

  let stop: ProviderError | undefined;
  for (const [index, idea] of ideas.entries()) {
    const { kind, ageBand, church } = idea;
    say(`${index + 1}/${ideas.length} ${idea.idea}`);
    const lines = [
      `# ${idea.idea}`,
      `Kind: ${kind}. Ages: ${ageBand}. Church: ${church ?? "none"}. Model: ${model}.`,
      `Expected: ${idea.expect}`,
    ];
    try {
      await tryIdea(counted, model, idea, lines);
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      const failure = `${error.code}: ${error.message}`;
      lines.push("## Failed", failure);
      say(failure);
      if (error.code === "provider_error") stop = error;
    }
    await writeFile(paths[index]!, `${lines.join("\n\n")}\n`);
    if (stop) break;
    say(`So far: ${dollars(costUsd)}`);
  }

  say(`Total: ${dollars(costUsd)}. Calls that failed with no answer are not counted in it.`);
  if (stop) throw stop;
  return { costUsd };
}

/** The folder and the model, or null when the help is wanted: a run costs money, so no guessing. */
export function readArguments(args: string[]): { folder: string; model: AnthropicModel } | null {
  const [folder, model = "claude-opus-5-6", ...more] = args;
  // A model's name where the folder goes means the folder was forgotten.
  if (!folder || folder.startsWith("-") || isAnthropicModel(folder)) return null;
  return isAnthropicModel(model) && more.length === 0 ? { folder, model } : null;
}

async function run(args: string[]) {
  const read = readArguments(args);
  if (!read) {
    console.error("This makes real, paid calls. Say which folder to write into, and the model if not Opus:");
    console.error(
      "  npx tsx --env-file=apps/creator/.env.local packages/story-engine/providers/anthropic/try-out/write-words.ts <folder> [model]",
    );
    process.exitCode = 1;
    return;
  }
  const ask = createAsk({ apiKey: () => anthropicApiKey() });
  const { folder, model } = read;
  try {
    await writeWords({ folder: resolve(folder), ask, model, ideas: TRY_OUT_IDEAS, say: console.log });
  } catch (error) {
    if (error instanceof AlreadyThere) console.error(error.message);
    // A ProviderError is already said. Anything else is a fault of this script.
    else if (!(error instanceof ProviderError)) throw error;
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run(process.argv.slice(2));
