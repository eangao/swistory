import { screenPrompt } from "../../prompts";
import type { Ask, AskReply } from "./ask";
import { createScreen } from "./screen";
import { playing, recorded } from "./testing";

const text = "A boy shares his kite.";

const answering = (answer: unknown): AskReply => ({
  ending: "answered",
  usage: { inputTokens: 1, outputTokens: 1 },
  model: "claude-haiku-5-5",
  requestId: null,
  answer,
  content: [],
});

/** Checks the text above on a model that answers with these replies. */
function check(...replies: AskReply[]) {
  const ask = playing(...replies);
  return { ask, result: createScreen(ask, "claude-haiku-5-5").check({ text }, {}) };
}

describe("the safety check", () => {
  it("lets fit words through", async () => {
    expect((await check(recorded("screen-allowed")).result).output).toEqual({ allowed: true, reason: null });
  });

  it("stops unfit words and gives the reason", async () => {
    expect((await check(recorded("screen-not-allowed")).result).output).toEqual({
      allowed: false,
      reason:
        "This one has more fighting and wounds than a small child should hear. A gentler idea would make a lovely story book.",
    });
  });

  it("asks its model with the prompt, at low effort", async () => {
    const { ask, result } = check(recorded("screen-allowed"));
    await result;

    const { system, message } = screenPrompt({ text });
    expect(ask.requests).toHaveLength(1);
    expect(ask.requests[0]).toMatchObject({
      model: "claude-haiku-5-5",
      effort: "low",
      system,
      messages: [{ role: "user", text: message }],
      maxTokens: 16_000,
    });
  });

  it("a refusal by the service is not allowed, with no reason", async () => {
    const refused: AskReply = {
      ending: "refused",
      usage: { inputTokens: 1, outputTokens: 0 },
      model: "claude-haiku-5-5",
      requestId: null,
    };
    expect((await check(refused).result).output).toEqual({ allowed: false, reason: null });
  });

  it("allowed words have no reason, whatever came with them", async () => {
    const { result } = check(answering({ allowed: true, reason: "A lovely idea." }));
    expect((await result).output).toEqual({ allowed: true, reason: null });
  });

  it.each(["", "  "])("a blank reason (%j) counts as none", async (reason) => {
    const { ask, result } = check(answering({ allowed: false, reason }));
    expect((await result).output).toEqual({ allowed: false, reason: null });
    expect(ask.requests).toHaveLength(1);
  });

  it("a job that has ended sends nothing", async () => {
    const ask = playing(recorded("screen-allowed"));
    const context = { signal: AbortSignal.abort() };

    await expect(createScreen(ask, "claude-haiku-5-5").check({ text }, context)).rejects.toMatchObject({
      code: "job_ended",
    });
    expect(ask.requests).toEqual([]);
  });

  it("the time allowed covers the second try too", async () => {
    let requests = 0;
    const ask: Ask = () => {
      requests += 1;
      return requests === 1 ? Promise.resolve(answering({ allowed: "no" })) : new Promise(() => {});
    };

    await expect(createScreen(ask, "claude-haiku-5-5").check({ text }, { timeoutMs: 20 })).rejects.toMatchObject({
      code: "provider_timeout",
    });
    expect(requests).toBe(2);
  });

  it("costs its tokens at the model's rates", async () => {
    const reply = recorded("screen-allowed");
    const { inputTokens, outputTokens } = reply.usage;

    const { costUsd, providerRequestId } = await check(reply).result;
    expect(costUsd).toBeCloseTo((inputTokens * 0.1 + outputTokens * 0.5) / 1_000_000, 12);
    expect(providerRequestId).toBe(reply.requestId);
  });
});
