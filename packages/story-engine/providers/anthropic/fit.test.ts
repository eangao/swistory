import { z } from "zod";
import type { AskPicture, AskReply } from "./ask";
import { askUntilFits, problemsOf, readWith, type Read } from "./fit";
import { playing } from "./testing";

const shape = z.object({ title: z.string(), pages: z.array(z.object({ text: z.string() })) });
type Answer = z.infer<typeof shape>;

/** The rule a shape cannot say: at most three words on a page. */
const rules = z.object({
  title: z.string(),
  pages: z.array(z.object({ text: z.string().refine((t) => t.split(" ").length <= 3, "At most 3 words") })),
});

const good: Answer = { title: "The Kite", pages: [{ text: "Ana runs." }, { text: "Ben laughs." }] };
const long: Answer = {
  title: "The Kite",
  pages: [{ text: "Marigold ran very far away." }, { text: "Bartholomew laughed and laughed." }],
};

const about = (id: string) => ({
  usage: { inputTokens: 1_000_000, outputTokens: 100_000 },
  model: "claude-opus-5-6",
  requestId: id,
});
const answered = (answer: unknown, id: string): AskReply => ({
  ...about(id),
  ending: "answered",
  answer,
  content: [
    { type: "thinking", thinking: "", signature: "signed" },
    { type: "text", text: JSON.stringify(answer) },
  ],
});
const noAnswer = (id: string): AskReply => ({ ...about(id), ending: "no_answer" });
const refusal = (id: string): AskReply => ({ ...about(id), ending: "refused" });

/** What one of the replies above costs: a million tokens in at 4.00, a tenth of that out at 20.00. */
const ONE = 6;

type Over = {
  read?: (answer: Answer) => Read<Answer> | Promise<Read<Answer>>;
  refused?: () => Answer;
  picture?: AskPicture;
};

function run(replies: AskReply[], over: Over = {}) {
  const ask = playing(...replies);
  const { signal } = new AbortController();
  const result = askUntilFits(ask, {
    what: "story.writeStory",
    model: "claude-opus-5-6",
    effort: "high",
    prompt: { system: "The rules.", message: "The question." },
    shape,
    maxTokens: 64_000,
    stream: true,
    signal,
    read: (answer) => readWith(rules, answer),
    ...over,
  });
  return { ask, signal, result };
}

async function thrownBy(work: Promise<unknown>): Promise<Error> {
  try {
    await work;
  } catch (error) {
    return error as Error;
  }
  throw new Error("Nothing was thrown");
}

const first = { role: "user", text: "The question." };

describe("askUntilFits", () => {
  it("a good first answer is used, after one request", async () => {
    const { ask, signal, result } = run([answered(good, "req_1")]);

    expect(await result).toEqual({ output: good, costUsd: ONE, providerRequestId: "req_1" });
    expect(ask.requests).toEqual([
      {
        model: "claude-opus-5-6",
        effort: "high",
        system: "The rules.",
        messages: [first],
        shape,
        maxTokens: 64_000,
        stream: true,
        signal,
      },
    ]);
    expect(ask.requests[0]!.signal).toBe(signal);
  });

  it("a misfit is sent back once with what is wrong, and the second answer is used", async () => {
    const misfit = answered(long, "req_1");
    const { ask, result } = run([misfit, answered(good, "req_2")]);

    expect(await result).toEqual({ output: good, costUsd: 2 * ONE, providerRequestId: "req_2" });
    expect(ask.requests).toHaveLength(2);
    const { messages, ...rest } = ask.requests[1]!;
    const { messages: before, ...same } = ask.requests[0]!;
    expect(rest).toEqual(same);
    expect(before).toEqual([first]);
    expect(messages).toHaveLength(3);
    expect(messages[0]).toEqual(first);
    const second = messages[1]!;
    if (second.role !== "assistant" || misfit.ending !== "answered") throw new Error("Not the first answer");
    expect(second.content).toBe(misfit.content);
    expect(messages[2]).toEqual({
      role: "user",
      text: [
        "That answer does not fit. What is wrong, with places in lists counted from 0:",
        "- pages.0.text: At most 3 words",
        "- pages.1.text: At most 3 words",
        "Send the whole answer again with these put right. Change whatever else has to change with them, and keep the rest as it was.",
      ].join("\n"),
    });
  });

  it("no answer at all asks the same again, and both are paid for", async () => {
    const { ask, result } = run([noAnswer("req_1"), answered(good, "req_2")]);

    expect(await result).toEqual({ output: good, costUsd: 2 * ONE, providerRequestId: "req_2" });
    expect(ask.requests).toHaveLength(2);
    expect(ask.requests[1]!.messages).toEqual([first]);
  });

  it.each([
    ["the repair round", () => answered(long, "req_1"), 3],
    ["the plain second try", () => noAnswer("req_1"), 1],
  ])("a picture is in the first message of %s too", async (_, reply, count) => {
    const picture = { mimeType: "image/png", data: "AQID" };
    const { ask, result } = run([reply(), answered(good, "req_2")], { picture });
    await result;

    for (const { messages } of ask.requests) expect(messages[0]).toEqual({ ...first, picture });
    expect(ask.requests[1]!.messages).toHaveLength(count);
  });

  it("two misfits are invalid_output, naming the places and none of the words", async () => {
    const { ask, result } = run([answered(long, "req_1"), answered(long, "req_2")]);

    const error = await thrownBy(result);
    expect(error).toMatchObject({ code: "invalid_output", retryable: false });
    expect(error.message).toContain("story.writeStory");
    expect(error.message).toContain("pages.0.text");
    expect(error.message).toContain("pages.1.text");
    expect(error.message).not.toMatch(/Marigold|Bartholomew|Kite/);
    expect(error.cause).toBeUndefined();
    expect(ask.requests).toHaveLength(2);
  });

  it("the message leaves out a reason that quotes the answer", async () => {
    const read = () => ({ output: null, problems: ["closingVerseRef: Marigold 3:16 is no such verse"] });
    const error = await thrownBy(run([answered(good, "req_1"), answered(good, "req_2")], { read }).result);

    expect(error.message).toContain("closingVerseRef");
    expect(error.message).not.toContain("Marigold");
  });

  it("a problem with no place is named the answer's, never whole", async () => {
    const read = () => ({ output: null, problems: ["Marigold is no such verse"] });
    const error = await thrownBy(run([answered(good, "req_1"), answered(good, "req_2")], { read }).result);

    expect(error.message).toContain("does not fit at answer,");
    expect(error.message).not.toContain("Marigold");
  });

  it("no answer twice is invalid_output", async () => {
    const { ask, result } = run([noAnswer("req_1"), noAnswer("req_2")]);

    await expect(result).rejects.toMatchObject({ code: "invalid_output" });
    expect(ask.requests).toHaveLength(2);
  });

  it("an output with problems is asked for again, then goes through as it is", async () => {
    const read = (answer: Answer) => ({ output: answer, problems: ["title: No such title"] });
    const { ask, result } = run([answered(good, "req_1"), answered(long, "req_2")], { read });

    expect(await result).toEqual({ output: long, costUsd: 2 * ONE, providerRequestId: "req_2" });
    expect(ask.requests).toHaveLength(2);
  });

  it("no second answer is invalid_output, also when the first could have gone through", async () => {
    const read = (answer: Answer) => ({ output: answer, problems: ["title: No such title"] });
    const { result } = run([answered(good, "req_1"), noAnswer("req_2")], { read });

    await expect(result).rejects.toMatchObject({ code: "invalid_output" });
  });

  it("an answer that is not in the shape is a misfit, and is not read", async () => {
    const read = vi.fn((answer: Answer) => readWith(rules, answer));
    const { ask, result } = run([answered({ title: 7, pages: [] }, "req_1"), answered(good, "req_2")], { read });

    expect((await result).output).toEqual(good);
    expect(read.mock.calls).toEqual([[good]]);
    expect(ask.requests[1]!.messages[2]).toMatchObject({ text: expect.stringContaining("\n- title: ") });
  });

  it.each([
    ["first", [refusal("req_1")], ONE, "req_1"],
    ["second", [answered(long, "req_1"), refusal("req_2")], 2 * ONE, "req_2"],
  ] as const)("a refusal of the %s request answers what the caller says, with its cost", async (_, replies, cost, id) => {
    const { ask, result } = run([...replies], { refused: () => good });

    expect(await result).toEqual({ output: good, costUsd: cost, providerRequestId: id });
    expect(ask.requests).toHaveLength(replies.length);
  });

  it.each([
    ["first", [refusal("req_1")]],
    ["second", [answered(long, "req_1"), refusal("req_2")]],
  ] as const)("a refusal of the %s request is provider_refused when the caller says nothing", async (_, replies) => {
    const { ask, result } = run([...replies]);

    await expect(result).rejects.toMatchObject({ code: "provider_refused" });
    expect(ask.requests).toHaveLength(replies.length);
  });
});

describe("problemsOf", () => {
  it("is empty for a value that fits", () => {
    expect(problemsOf(rules, good)).toEqual([]);
  });

  it("names each place and why", () => {
    expect(problemsOf(rules, long)).toEqual(["pages.0.text: At most 3 words", "pages.1.text: At most 3 words"]);
  });

  it("calls a rule on the whole the answer's", () => {
    expect(problemsOf(z.object({}).refine(() => false, "Not both"), {})).toEqual(["answer: Not both"]);
  });
});

describe("readWith", () => {
  it("is the value as the schema gives it back, or the problems and no output", () => {
    const trimmed = z.string().trim().min(1, "Empty");
    expect(readWith(trimmed, " a ")).toEqual({ output: "a", problems: [] });
    expect(readWith(trimmed, " ")).toEqual({ output: null, problems: ["answer: Empty"] });
  });
});
