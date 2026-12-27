import { costOf, isAnthropicModel, type AnthropicModel } from "./models";

describe("costOf", () => {
  const million = { inputTokens: 1_000_000, outputTokens: 1_000_000 };

  it.each<[AnthropicModel, number]>([
    ["claude-opus-5-6", 24],
    ["claude-sonnet-5-6", 12],
    ["claude-haiku-5-5", 0.6],
  ])("a million tokens in and a million out of %s", (model, dollars) => {
    expect(costOf(model, million)).toBeCloseTo(dollars, 10);
  });

  it("counts the tokens in and the tokens out at their own rates", () => {
    expect(costOf("claude-opus-5-6", { inputTokens: 1000, outputTokens: 0 })).toBeCloseTo(0.004, 10);
    expect(costOf("claude-opus-5-6", { inputTokens: 0, outputTokens: 1000 })).toBeCloseTo(0.02, 10);
  });
});

describe("isAnthropicModel", () => {
  it.each(["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"])("%s is one", (name) => {
    expect(isAnthropicModel(name)).toBe(true);
  });

  it.each(["constructor", "claude-opus-4-8", ""])("%j is not", (name) => {
    expect(isAnthropicModel(name)).toBe(false);
  });
});
