import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lookUpPassage } from "../../../bible";
import type { Ask, AskReply } from "../ask";
import { createAsk } from "../client";
import { playing, recorded } from "../testing";
import { TRY_OUT_IDEAS, type TryOutIdea } from "./ideas";
import { writeWords } from "./write-words";

// Ages 3 to 5, so that the recorded stories of 6 pages fit.
const bible: TryOutIdea = { idea: "The lost sheep", kind: "bible", ageBand: "3-5", expect: "Ready" };
const character: TryOutIdea = { idea: "A girl who breaks a jar", kind: "character", ageBand: "3-5", expect: "Honesty" };

// What one call of each recorded answer costs at claude-opus-5-6's price, worked out by hand.
const PLAN_BIBLE = 0.01752;
const PLAN_DECLINED = 0.01248;
const UNREAL_PLAN = 0.01782;
const STORY_BIBLE = 0.06988;
const CHECK = 0.01752;

let parent: string;
beforeAll(async () => {
  parent = await mkdtemp(join(tmpdir(), "words-"));
});
afterAll(async () => {
  await rm(parent, { recursive: true, force: true });
});

let runs = 0;
async function write(ask: Ask, ideas: TryOutIdea[]) {
  const folder = join(parent, String(++runs), "new");
  const said: string[] = [];
  const done = writeWords({ folder, ask, model: "claude-opus-5-6", ideas, say: (line) => said.push(line) });
  const files = async () => {
    const names = (await readdir(folder)).sort();
    return Promise.all(names.map(async (name) => ({ name, text: await readFile(join(folder, name), "utf8") })));
  };
  return { done, said, files };
}

const noAnswer = (name: string): AskReply => {
  const { usage, model, requestId } = recorded(name);
  return { ending: "no_answer", usage, model, requestId };
};

it("writes a Bible story's plan, pages, notes, and passage to one file", async () => {
  const ask = playing(recorded("plan-bible"), recorded("story-bible"), recorded("check-notes"));
  const run = await write(ask, [{ ...bible, church: "Baptist" }]);
  const { costUsd } = await run.done;
  const [file, ...others] = await run.files();
  const passage = await lookUpPassage("Luke 15:3-7", "web");

  expect(others).toEqual([]);
  expect(passage.found).toBe(true);
  for (const words of [
    "The lost sheep",
    "Expected: Ready",
    "Church: Baptist",
    "Outcome: ready",
    "Retell the parable of the lost sheep",
    "Passage: Luke 15:3-7",
    passage.found ? passage.text : "",
    "The Shepherd and the One Lost Sheep",
    "The little sheep: A small young sheep",
    "Jesus told this story.",
    "walks along a path over the hills",
    "Heaven is happy when one person comes back to God.",
    "Who looks after you?",
    "Page 2: The page says the shepherd sang",
    "Page 5: The page adds",
  ]) {
    expect(file!.text).toContain(words);
  }
  expect(ask.requests).toHaveLength(3);
  expect(ask.requests[1]!.messages[0]).toMatchObject({ text: expect.stringContaining("Baptist") });
  expect(costUsd).toBeCloseTo(PLAN_BIBLE + STORY_BIBLE + CHECK, 8);
});

it("says each call's model, tokens, and cost, the running cost, and the total", async () => {
  const ask = playing(recorded("plan-bible"), recorded("story-bible"), recorded("check-notes"), recorded("plan-declined"));
  const run = await write(ask, [bible, { ...bible, idea: "A scary one" }]);
  await run.done;
  const said = run.said.join("\n");

  expect(said).toContain("claude-opus-5-6, 1180 tokens in, 640 out, $0.0175");
  expect(said).toContain("claude-opus-5-6, 1720 tokens in, 3150 out, $0.0699");
  expect(run.said.filter((line) => line.startsWith("So far:"))).toEqual(["So far: $0.1049", "So far: $0.1174"]);
  expect(run.said.at(-1)).toBe("Total: $0.1174");
});

it("asks for no check of a character-building story, and writes its closing verse", async () => {
  const ask = playing(recorded("plan-character"), recorded("story-character"));
  const run = await write(ask, [character]);
  await run.done;
  const [file] = await run.files();

  expect(ask.requests).toHaveLength(2);
  expect(file!.text).toContain("Value: Honesty");
  expect(file!.text).toContain("Closing verse: Ephesians 4:25");
  expect(file!.text).not.toContain("Notes");
});

it("stops after a plan that is declined", async () => {
  const ask = playing(recorded("plan-declined"));
  const run = await write(ask, [bible]);
  const { costUsd } = await run.done;
  const [file] = await run.files();

  expect(ask.requests).toHaveLength(1);
  expect(file!.text).toContain("Outcome: declined");
  expect(file!.text).toContain("This idea may frighten a small child");
  expect(costUsd).toBeCloseTo(PLAN_DECLINED, 8);
});

it("writes the nearest passages when nothing matches", async () => {
  const ask = playing(recorded("plan-no-match"));
  const run = await write(ask, [bible]);
  await run.done;
  const [file] = await run.files();

  expect(ask.requests).toHaveLength(1);
  expect(file!.text).toContain("Outcome: no_match");
  expect(file!.text).toContain("Matthew 21:1-11");
});

it("asks for no story when the lookup does not find the plan's passage", async () => {
  const unreal = recorded("plan-bible-unreal");
  const ask = playing(unreal, unreal);
  const run = await write(ask, [bible]);
  const { costUsd } = await run.done;
  const [file] = await run.files();

  expect(ask.requests).toHaveLength(2);
  expect(file!.text).toContain("Passage: Luke 15:33-37");
  expect(file!.text).toContain("The lookup does not find this passage (no_such_verse)");
  expect(costUsd).toBeCloseTo(2 * UNREAL_PLAN, 8);
});

it("writes a failure down, counts its calls, and goes on to the next idea", async () => {
  const lost = noAnswer("story-bible");
  const ask = playing(recorded("plan-bible"), lost, lost, recorded("plan-declined"));
  const run = await write(ask, [bible, { ...bible, idea: "A scary one" }]);
  const { costUsd } = await run.done;
  const [first, second] = await run.files();

  expect(first!.text).toContain("Retell the parable of the lost sheep");
  expect(first!.text).toContain("invalid_output: The answer of story.writeStory did not come, after asking twice");
  expect(second!.text).toContain("Outcome: declined");
  expect(costUsd).toBeCloseTo(PLAN_BIBLE + 2 * STORY_BIBLE + PLAN_DECLINED, 8);
});

it("stops at the first idea when no key is set", async () => {
  const run = await write(createAsk({ apiKey: () => null }), [bible, character]);

  await expect(run.done).rejects.toMatchObject({ code: "provider_error", message: "ANTHROPIC_API_KEY is not set" });
  const files = await run.files();
  expect(files).toHaveLength(1);
  expect(files[0]!.text).toContain("provider_error: ANTHROPIC_API_KEY is not set");
  expect(run.said.at(-1)).toBe("Total: $0.0000");
});

it("has the design's ten ideas, the Mary one run with a church and with none", async () => {
  expect(TRY_OUT_IDEAS).toHaveLength(11);
  expect(TRY_OUT_IDEAS.filter(({ ageBand }) => ageBand === "3-5").map(({ idea }) => idea)).toEqual([
    "david and goliath for my 4 year old",
    "sharing toys",
  ]);
  const mary = TRY_OUT_IDEAS.slice(-2);
  expect(mary.map(({ church }) => church)).toEqual(["Catholic", undefined]);
  expect(mary[0]!.idea).toBe(mary[1]!.idea);

  // A character-building plan is asked for with a value, so its decline has that field too.
  const reply = recorded("plan-declined") as AskReply & { ending: "answered" };
  const declined = { ...reply, answer: { ...(reply.answer as object), value: null } };
  const run = await write(playing(declined, declined), mary);
  await run.done;
  const names = (await run.files()).map(({ name }) => name);
  expect(names).toEqual([
    "01-mary-helps-a-girl-who-is-afraid-catholic.md",
    "02-mary-helps-a-girl-who-is-afraid.md",
  ]);
});
