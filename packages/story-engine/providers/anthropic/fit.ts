import type { z } from "zod";
import type { Prompt } from "../../prompts";
import type { CallResult } from "../adapter";
import { ProviderError } from "../errors";
import type { Ask, AskMessage, AskPicture, AskReply, Effort } from "./ask";
import { costOf, type AnthropicModel } from "./models";

/** The room for an answer in tokens, the model's thinking included. */
export const ROOM = { story: 64_000, other: 16_000 };

/** How long a method may take when its caller does not say. */
export const TIME_MS = { story: 300_000, other: 120_000 };

/**
 * What an answer came to. A null output cannot be used. With problems and an output, it is asked
 * for again and then goes through as it is.
 *
 * A problem is "place: why". The model is told all of it; an error of ours keeps only the place.
 */
export type Read<T> = { output: T | null; problems: string[] };

type Call<Answer, T> = {
  /** The method, for our own message: "story.writeStory". */
  what: string;
  model: AnthropicModel;
  effort: Effort;
  prompt: Prompt;
  /** Sent with the prompt's message, on both tries. */
  picture?: AskPicture;
  shape: z.ZodType<Answer>;
  maxTokens: number;
  stream?: boolean;
  signal: AbortSignal;
  /** Maps an answer in the shape to the output and checks it. */
  read: (answer: Answer) => Read<T> | Promise<Read<T>>;
  /** What a refusal by the service answers. Left out, it throws `provider_refused`. */
  refused?: () => T;
};

/** "pages.3.text: At most 25 words", one per issue; "answer" for a rule on the whole. */
export function problemsOf(schema: z.ZodType, value: unknown): string[] {
  const issues = schema.safeParse(value).error?.issues ?? [];
  return issues.map((issue) => `${issue.path.join(".") || "answer"}: ${issue.message}`);
}

/** A plain read: the value when the schema takes it, else its problems. */
export function readWith<T>(schema: z.ZodType<T>, value: unknown): Read<T> {
  const result = schema.safeParse(value);
  return result.success
    ? { output: result.data, problems: [] }
    : { output: null, problems: problemsOf(schema, value) };
}

const repairMessage = (problems: string[]) =>
  [
    "That answer does not fit. What is wrong, with places in lists counted from 0:",
    ...problems.map((problem) => `- ${problem}`),
    "Send the whole answer again with these put right. Change whatever else has to change with them, and keep the rest as it was.",
  ].join("\n");

/** What comes before the first colon. A problem with no colon names no place, so it is the answer's. */
const placeOf = (problem: string) => (problem.includes(":") ? problem.split(":")[0]! : "answer");

/** The reasons may quote the answer, so only the places are named. */
function misfit(what: string, problems: string[]): ProviderError {
  const places = [...new Set(problems.map(placeOf))];
  const where = places.length > 0 ? `does not fit at ${places.join(", ")}` : "did not come";
  return new ProviderError("invalid_output", `The answer of ${what} ${where}, after asking twice`);
}

/**
 * Asks, checks the answer, and asks once more when it does not fit: with what was wrong, or the
 * same again when there was no answer to show. Never a third time. The cost is every request's.
 * Call it inside `withinTime`, with its signal.
 */
export async function askUntilFits<Answer, T>(ask: Ask, call: Call<Answer, T>): Promise<CallResult<T>> {
  const { what, model, effort, prompt, picture, shape, maxTokens, stream, signal } = call;
  const first: AskMessage = { role: "user", text: prompt.message, picture };
  let costUsd = 0;

  async function send(messages: AskMessage[]): Promise<AskReply> {
    const reply = await ask({ model, effort, system: prompt.system, messages, shape, maxTokens, stream, signal });
    costUsd += costOf(model, reply.usage);
    return reply;
  }

  async function read(reply: AskReply): Promise<Read<T>> {
    if (reply.ending === "refused") {
      if (!call.refused) throw new ProviderError("provider_refused", `The words service refused ${what}`);
      return { output: call.refused(), problems: [] };
    }
    if (reply.ending === "no_answer") return { output: null, problems: [] };
    const shaped = readWith(shape, reply.answer);
    return shaped.output === null ? { output: null, problems: shaped.problems } : call.read(shaped.output);
  }

  let reply = await send([first]);
  let { output, problems } = await read(reply);

  if (output === null || problems.length > 0) {
    reply = await send(
      reply.ending === "answered"
        ? [first, { role: "assistant", content: reply.content }, { role: "user", text: repairMessage(problems) }]
        : [first],
    );
    ({ output, problems } = await read(reply));
  }

  if (output === null) throw misfit(what, problems);
  return { output, costUsd, providerRequestId: reply.requestId };
}
