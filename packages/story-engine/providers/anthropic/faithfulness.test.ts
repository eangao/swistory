import { faithfulnessPrompt } from "../../prompts";
import type { AskReply } from "./ask";
import { createFaithfulness } from "./faithfulness";
import { playing, recorded } from "./testing";

const input = {
  scriptureRef: "Luke 15:3-7",
  passageText: "The words of the passage.",
  pages: ["One.", "Two.", "Three.", "Four.", "Five.", "Six."],
};

const answering = (notes: { pageNumber: number; note: string }[]): AskReply => ({
  ending: "answered",
  usage: { inputTokens: 1, outputTokens: 1 },
  model: "claude-opus-5-6",
  requestId: null,
  answer: { notes },
  content: [],
});

/** Checks the story above on a model that answers with these replies. */
function check(...replies: AskReply[]) {
  const ask = playing(...replies);
  return { ask, result: createFaithfulness(ask, "claude-opus-5-6").check(input, {}) };
}

describe("the check against the passage", () => {
  it("answers each thing the story added, with its page", async () => {
    const { output } = await check(recorded("check-notes")).result;
    expect(output).toEqual([
      { pageNumber: 2, note: "The page says the shepherd sang while looking, which the passage does not say." },
      { pageNumber: 5, note: "The page adds that the neighbors brought bread to share." },
    ]);
  });

  it("answers an empty list when nothing was added, after one request", async () => {
    const { ask, result } = check(recorded("check-clean"));
    expect((await result).output).toEqual([]);
    expect(ask.requests).toHaveLength(1);
  });

  it("asks its model with the prompt, at high effort, for a list of notes", async () => {
    const { ask, result } = check(recorded("check-clean"));
    await result;

    const { system, message } = faithfulnessPrompt(input);
    expect(ask.requests[0]).toMatchObject({
      model: "claude-opus-5-6",
      effort: "high",
      system,
      messages: [{ role: "user", text: message }],
      maxTokens: 16_000,
    });
    expect(ask.requests[0]!.shape.safeParse({ notes: [] }).success).toBe(true);
    expect(ask.requests[0]!.shape.safeParse([]).success).toBe(false);
  });

  it("sends a note on a page the story does not have back, and after a second is invalid_output", async () => {
    const past = answering([{ pageNumber: 7, note: "A song was added." }]);
    const { ask, result } = check(past, past);

    await expect(result).rejects.toMatchObject({ code: "invalid_output" });
    expect(ask.requests).toHaveLength(2);
    expect(ask.requests[1]!.messages[2]).toMatchObject({
      text: expect.stringContaining("- notes.0.pageNumber: this story has 6 pages"),
    });
  });

  it("tells every problem of one answer at once", async () => {
    const both = answering([
      { pageNumber: 7, note: "A song was added." },
      { pageNumber: 2, note: " " },
    ]);
    const { ask, result } = check(both, recorded("check-clean"));

    expect((await result).output).toEqual([]);
    const repair = ask.requests[1]!.messages[2] as { text: string };
    expect(repair.text).toContain("- notes.0.pageNumber: ");
    expect(repair.text).toContain("- notes.1.note: ");
  });

  it.each([0, 1.5])("a page number of %d is a misfit", async (pageNumber) => {
    const wrong = answering([{ pageNumber, note: "A song was added." }]);
    await expect(check(wrong, wrong).result).rejects.toMatchObject({ code: "invalid_output" });
  });

  it("a refusal by the service throws", async () => {
    const refused: AskReply = {
      ending: "refused",
      usage: { inputTokens: 1, outputTokens: 0 },
      model: "claude-opus-5-6",
      requestId: null,
    };
    await expect(check(refused).result).rejects.toMatchObject({ code: "provider_refused" });
  });
});
