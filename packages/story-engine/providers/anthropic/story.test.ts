import type { z } from "zod";
import type { MethodInput } from "../../contract";
import { storyPrompt } from "../../prompts";
import { honestyDraft, sampleDraft } from "../../sample/book";
import type { AskReply } from "./ask";
import { costOf } from "./models";
import { createStory } from "./story";
import { playing, recorded } from "./testing";

const MODEL = "claude-opus-5-6";

type StoryInput = MethodInput<"story", "writeStory">;

const bible: StoryInput = {
  kind: "bible",
  plan: "A shepherd looks for one lost sheep and carries it home.",
  ageBand: "3-5",
  pageCount: 6,
  scriptureRef: "Luke 15:3-7",
  // Stands for the lookup's words, which are never typed by hand.
  passageText: "[the words of the passage]",
};
const character: StoryInput = {
  kind: "character",
  plan: "A girl breaks a jar and then tells the truth.",
  ageBand: "3-5",
  pageCount: 6,
  scriptureRef: null,
  passageText: null,
};

type Answer = { pages: object[] } & Record<string, unknown>;

/** A recorded reply, with the answer in it. */
function answered(name: string) {
  const reply = recorded(name);
  if (reply.ending !== "answered") throw new Error(`${name} has no answer`);
  return { ...reply, answer: reply.answer as Answer };
}

/** A recorded answer with some fields changed. */
function changed(name: string, fields: Record<string, unknown>): AskReply {
  const reply = answered(name);
  return { ...reply, answer: { ...reply.answer, ...fields } };
}

function write(input: StoryInput, ...replies: AskReply[]) {
  const ask = playing(...replies);
  return { ask, result: createStory(ask, MODEL).writeStory(input, {}) };
}

/** The fields of the shape a request asked for. */
const fieldsOf = (shape: z.ZodType) => Object.keys((shape as z.ZodObject).shape);

/** The problems listed in the message that asks again. */
function sentBack(ask: ReturnType<typeof playing>): string[] {
  const message = ask.requests[1]!.messages[2] as { text: string };
  return message.text.split("\n").filter((line) => line.startsWith("- "));
}

const costOfBoth = (first: string, second: string) =>
  costOf(MODEL, recorded(first).usage) + costOf(MODEL, recorded(second).usage);

describe("writeStory", () => {
  it("a Bible story comes with the passage it was given, and no value or closing verse", async () => {
    const { ask, result } = write(bible, recorded("story-bible"));

    expect((await result).output).toEqual({
      ...sampleDraft,
      kind: "bible",
      scriptureRef: "Luke 15:3-7",
      value: null,
      closingVerseRef: null,
    });
    expect(ask.requests).toHaveLength(1);
    const { shape } = ask.requests[0]!;
    expect(fieldsOf(shape)).toEqual(["title", "characters", "cover", "pages", "questions"]);
    expect(shape.safeParse(answered("story-bible").answer).success).toBe(true);
  });

  it("the kind and the passage are the input's, whatever the answer says", async () => {
    const own = changed("story-bible", { kind: "character", scriptureRef: "John 3:16" });
    const { ask, result } = write(bible, own);

    expect((await result).output).toMatchObject({ kind: "bible", scriptureRef: "Luke 15:3-7" });
    expect(ask.requests).toHaveLength(1);
  });

  it("a character-building story comes with its value and a tidy closing verse, and no passage", async () => {
    const untidy = changed("story-character", { closingVerseRef: "ephesians 4:25" });
    const { ask, result } = write(character, untidy);

    expect((await result).output).toEqual({ ...honestyDraft, scriptureRef: null });
    expect(fieldsOf(ask.requests[0]!.shape)).toEqual([
      "title",
      "value",
      "characters",
      "cover",
      "pages",
      "closingVerseRef",
      "questions",
    ]);
  });

  // The SDK refuses this much room without a stream.
  it("is streamed, at high effort, with the most room and the passage's words", async () => {
    const { ask, result } = write(bible, recorded("story-bible"));
    await result;

    const { system, message } = storyPrompt(bible);
    expect(ask.requests[0]).toMatchObject({
      model: MODEL,
      effort: "high",
      stream: true,
      maxTokens: 64_000,
      system,
      messages: [{ role: "user", text: message }],
    });
    expect(message).toContain("[the words of the passage]");
  });
});

describe("a story that does not fit", () => {
  it("a page with too many words is sent back by its place, and the second answer is used", async () => {
    const { ask, result } = write(character, recorded("story-long-page"), recorded("story-character"));

    const { output, costUsd, providerRequestId } = await result;
    expect(output.pages[3]!.text).toBe(honestyDraft.pages[3]!.text);
    expect(providerRequestId).toBe("req_recorded_story_character");
    expect(costUsd).toBeCloseTo(costOfBoth("story-long-page", "story-character"));
    expect(sentBack(ask)).toEqual(["- pages.3.text: At most 25 words for ages 3-5"]);
  });

  it("an unreal closing verse is sent back", async () => {
    const { ask, result } = write(character, recorded("story-unreal-verse"), recorded("story-character"));

    expect((await result).output.closingVerseRef).toBe("Ephesians 4:25");
    expect(sentBack(ask)).toEqual(["- closingVerseRef: no such verse"]);
  });

  it("a closing verse of four verses is sent back", async () => {
    const four = changed("story-character", { closingVerseRef: "Ephesians 4:25-28" });
    const { ask, result } = write(character, four, recorded("story-character"));
    await result;

    expect(sentBack(ask)).toEqual(["- closingVerseRef: must be one to three verses next to each other"]);
  });

  it.each(["closingVerseRef", "value"])("a blank %s is named once", async (field) => {
    const blank = changed("story-character", { [field]: "  " });
    const { ask, result } = write(character, blank, recorded("story-character"));
    await result;

    expect(sentBack(ask)).toEqual([expect.stringMatching(`^- ${field}: `)]);
  });

  it.each(["closingVerseRef", "value"])("a missing %s is named once", async (field) => {
    const missing = changed("story-character", { [field]: undefined });
    const { ask, result } = write(character, missing, recorded("story-character"));
    await result;

    expect(sentBack(ask)).toEqual([expect.stringMatching(`^- ${field}: `)]);
  });

  it("a wrong number of pages and an unreal verse are both in the one message", async () => {
    const both = changed("story-unreal-verse", { pages: answered("story-unreal-verse").answer.pages.slice(1) });
    const { ask, result } = write(character, both, recorded("story-character"));
    await result;

    expect(sentBack(ask)).toEqual(["- pages: This book has 6 pages", "- closingVerseRef: no such verse"]);
    expect(ask.requests).toHaveLength(2);
  });

  // A list over its limit stops the draft's other rules from running.
  it.each([
    ["questions", 6],
    ["characters", 5],
  ] as const)("too many %s do not hide a long page or a wrong page count", async (list, count) => {
    const long = answered("story-long-page").answer;
    const one = (long[list] as unknown[])[0];
    const over = changed("story-long-page", {
      [list]: Array.from({ length: count }, () => one),
      pages: long.pages.slice(0, 5),
    });
    const { ask, result } = write(character, over, recorded("story-character"));
    await result;

    const lines = sentBack(ask);
    expect(lines).toHaveLength(3);
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.stringMatching(`^- ${list}: `),
        "- pages: This book has 6 pages",
        "- pages.3.text: At most 25 words for ages 3-5",
      ]),
    );
  });

  it("a blank page is named once", async () => {
    const { pages } = answered("story-character").answer;
    const blank = changed("story-character", { pages: [{ ...pages[0], text: " " }, ...pages.slice(1)] });
    const { ask, result } = write(character, blank, recorded("story-character"));
    await result;

    expect(sentBack(ask)).toEqual(["- pages.0.text: Must not be empty"]);
  });

  it.each([
    ["story-long-page", "pages.3.text"],
    ["story-unreal-verse", "closingVerseRef"],
  ])("%s twice is invalid_output", async (name, place) => {
    const { ask, result } = write(character, recorded(name), recorded(name));

    await expect(result).rejects.toMatchObject({
      code: "invalid_output",
      message: expect.stringContaining(`does not fit at ${place},`),
    });
    expect(ask.requests).toHaveLength(2);
  });
});

describe("a Bible story that lists Jesus", () => {
  const look = { description: "A man in a plain robe." };
  const listing = (...names: string[]) =>
    changed("story-bible", { characters: names.map((name) => ({ name, ...look })) });
  const notDrawn = { ...bible, jesus: "not-drawn" } as const;
  const namesIn = async (result: ReturnType<typeof write>["result"]) =>
    (await result).output.characters.map(({ name }) => name);

  it("is sent back when he is not drawn, by his place, and the one without him is used", async () => {
    const { ask, result } = write(notDrawn, listing("Peter", "The Risen Jesus"), listing("Peter", "John"));

    expect(await namesIn(result)).toEqual(["Peter", "John"]);
    expect(sentBack(ask)).toEqual([expect.stringMatching(/^- characters\.1\.name: Jesus is not drawn/)]);
  });

  it("goes through as it is when the second still lists him", async () => {
    const { ask, result } = write(notDrawn, listing("Jesus", "Peter"), listing("Peter", "Jesus"));

    expect(await namesIn(result)).toEqual(["Peter", "Jesus"]);
    expect(ask.requests).toHaveLength(2);
  });

  it("is not sent back for another who only has his name in theirs", async () => {
    const { ask, result } = write(notDrawn, listing("Mary, the mother of Jesus"));
    await result;
    expect(ask.requests).toHaveLength(1);
  });

  it.each(["face", "no-face", undefined] as const)("is used at once with %s", async (jesus) => {
    const { ask, result } = write({ ...bible, ...(jesus && { jesus }) }, listing("Jesus", "Peter"));

    expect(await namesIn(result)).toEqual(["Jesus", "Peter"]);
    expect(ask.requests).toHaveLength(1);
  });

  it("is still refused when it is wrong in another way too, twice", async () => {
    const { pages } = answered("story-bible").answer;
    const both = changed("story-bible", { characters: [{ name: "Jesus", ...look }], pages: pages.slice(1) });
    const { ask, result } = write(notDrawn, both, both);

    await expect(result).rejects.toMatchObject({
      code: "invalid_output",
      message: expect.stringContaining("does not fit at pages, characters.0.name,"),
    });
    expect(ask.requests).toHaveLength(2);
  });

  it("a child called Jesus in a character-building story is used at once", async () => {
    const child = changed("story-character", { characters: [{ name: "Jesus", ...look }] });
    const { ask, result } = write({ ...character, jesus: "not-drawn" }, child);

    expect(await namesIn(result)).toEqual(["Jesus"]);
    expect(ask.requests).toHaveLength(1);
  });
});

describe("an answer that is not there", () => {
  const usage = { inputTokens: 1000, outputTokens: 64_000 };

  it("is asked for again, and the second is used", async () => {
    const none: AskReply = { ending: "no_answer", usage, model: MODEL, requestId: "req_none" };
    const { ask, result } = write(bible, none, recorded("story-bible"));

    expect((await result).output.title).toBe(sampleDraft.title);
    expect(ask.requests).toHaveLength(2);
  });

  it("a refusal is provider_refused", async () => {
    const refused: AskReply = { ending: "refused", usage, model: MODEL, requestId: "req_refused" };
    const { ask, result } = write(bible, refused);

    await expect(result).rejects.toMatchObject({ code: "provider_refused" });
    expect(ask.requests).toHaveLength(1);
  });
});
