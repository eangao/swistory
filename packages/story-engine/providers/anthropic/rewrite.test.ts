import type { AgeBand } from "../../contract";
import { rewritePrompt } from "../../prompts";
import type { AskReply } from "./ask";
import { createRewrite } from "./rewrite";
import { playing, recorded } from "./testing";

const inputFor = (ageBand: AgeBand) => ({
  kind: "character" as const,
  ageBand,
  pages: ["Ben had a red kite.", "Mia had none.", "Ben gave her a turn."],
  pageNumber: 2,
});

/** Rewrites page 2 of the story above on a model that answers with these replies. */
function rewrite(ageBand: AgeBand, ...replies: AskReply[]) {
  const ask = playing(...replies);
  return { ask, result: createRewrite(ask, "claude-sonnet-5-6").rewritePage(inputFor(ageBand), {}) };
}

describe("a rewrite of a page", () => {
  it("answers the new words", async () => {
    const { output } = await rewrite("3-5", recorded("rewrite")).result;
    expect(output).toEqual({ text: "Mia had no kite. She watched Ben's kite fly high." });
  });

  it("asks its model with the prompt, at medium effort", async () => {
    const { ask, result } = rewrite("3-5", recorded("rewrite"));
    await result;

    const { system, message } = rewritePrompt(inputFor("3-5"));
    expect(ask.requests).toHaveLength(1);
    expect(ask.requests[0]).toMatchObject({
      model: "claude-sonnet-5-6",
      effort: "medium",
      system,
      messages: [{ role: "user", text: message }],
      maxTokens: 16_000,
    });
  });

  it("sends words over the age's limit back, and after a second is invalid_output", async () => {
    const long = recorded("rewrite-long");
    const { ask, result } = rewrite("3-5", long, long);

    await expect(result).rejects.toMatchObject({ code: "invalid_output" });
    expect(ask.requests).toHaveLength(2);
    expect(ask.requests[1]!.messages[2]).toMatchObject({
      text: expect.stringContaining("- text: At most 25 words for ages 3-5"),
    });
  });

  it("takes the same words at once for an older child", async () => {
    const { ask, result } = rewrite("6-8", recorded("rewrite-long"));
    await result;
    expect(ask.requests).toHaveLength(1);
  });

  it("a refusal by the service throws", async () => {
    const refused: AskReply = {
      ending: "refused",
      usage: { inputTokens: 1, outputTokens: 0 },
      model: "claude-sonnet-5-6",
      requestId: null,
    };
    await expect(rewrite("3-5", refused).result).rejects.toMatchObject({ code: "provider_refused" });
  });
});
