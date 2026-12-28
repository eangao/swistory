import type { Usage } from "./ask";

const MILLION = 1_000_000;

// The models this app has, and the service's public list price of each in US dollars per million
// tokens. The last one costs more past 100,000 tokens in, which no prompt here comes near.
const DOLLARS_PER_MILLION = {
  "claude-opus-5-6": { input: 4, output: 20 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};

export type AnthropicModel = keyof typeof DOLLARS_PER_MILLION;

export function isAnthropicModel(name: string): name is AnthropicModel {
  return Object.hasOwn(DOLLARS_PER_MILLION, name);
}

/** What the tokens cost, in US dollars. */
export function costOf(model: AnthropicModel, usage: Usage): number {
  const rate = DOLLARS_PER_MILLION[model];
  return (usage.inputTokens * rate.input + usage.outputTokens * rate.output) / MILLION;
}
