import Anthropic, { APIConnectionTimeoutError, APIError } from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ProviderError } from "../errors";
import type { Ask, AskMessage, AskPicture, AskReply, AskRequest } from "./ask";

type Message = Anthropic.Messages.Message;
type Params = Anthropic.Messages.MessageCreateParamsNonStreaming;

function openClient(apiKey: string, fetch: typeof globalThis.fetch | undefined): Anthropic {
  return new Anthropic({
    apiKey,
    // The SDK fills in what is left out from the environment. Everything that could send the key
    // elsewhere, sign in as someone else, or write a prompt down is set here instead.
    authToken: null,
    baseURL: "https://api.anthropic.com",
    defaultHeaders: { authorization: `Bearer ${apiKey}`, "x-api-key": null, "anthropic-beta": null },
    logLevel: "off",
    openTelemetry: false,
    // The making job tries an outage again itself.
    maxRetries: 1,
    fetch,
  });
}

/** The picture goes before the words about it. */
function withPicture(text: string, { mimeType, data }: AskPicture): Anthropic.Messages.ContentBlockParam[] {
  const media_type = mimeType as Anthropic.Messages.Base64ImageSource["media_type"];
  return [
    { type: "image", source: { type: "base64", media_type, data } },
    { type: "text", text },
  ];
}

function toParam(message: AskMessage): Anthropic.Messages.MessageParam {
  if (message.role === "assistant") {
    return { role: "assistant", content: message.content as Anthropic.Messages.ContentBlockParam[] };
  }
  const { text, picture } = message;
  return { role: "user", content: picture ? withPicture(text, picture) : text };
}

function toParams(request: AskRequest): Params {
  return {
    model: request.model,
    max_tokens: request.maxTokens,
    system: request.system,
    messages: request.messages.map(toParam),
    output_config: {
      effort: request.effort,
      // Only the schema: with the helper's own `parse` the SDK throws on a misfit, and the token
      // counts are lost.
      format: { type: "json_schema", schema: zodOutputFormat(request.shape).schema },
    },
  };
}

async function send(client: Anthropic, request: AskRequest): Promise<{ message: Message; requestId: string | null }> {
  const params = toParams(request);
  const options = { signal: request.signal };
  if (request.stream) {
    const stream = client.messages.stream(params, options);
    const message = await stream.finalMessage();
    return { message, requestId: stream.request_id ?? null };
  }
  const message = await client.messages.create(params, options);
  return { message, requestId: message._request_id ?? null };
}

function parseJson(text: string): { answer: unknown } | null {
  try {
    return { answer: JSON.parse(text) };
  } catch {
    return null;
  }
}

/** Why it stopped is read before the content: a refusal or a cut answer may hold half an answer. */
function toReply(message: Message, requestId: string | null): AskReply {
  const about = {
    usage: { inputTokens: message.usage.input_tokens, outputTokens: message.usage.output_tokens },
    model: message.model,
    requestId,
  };
  if (message.stop_reason === "refusal") return { ...about, ending: "refused" };
  if (message.stop_reason !== "end_turn" && message.stop_reason !== "stop_sequence") {
    return { ...about, ending: "no_answer" };
  }
  // By type, never by place: the model's thinking comes first.
  const text = message.content.find((block) => block.type === "text");
  const parsed = text ? parseJson(text.text) : null;
  if (!parsed) return { ...about, ending: "no_answer" };
  return { ...about, ending: "answered", answer: parsed.answer, content: message.content };
}

const isOutage = (status: number) => status === 408 || status === 409 || status === 429 || status >= 500;

/**
 * Our own words and a status number. The service's message can hold the prompt, so neither it nor
 * the error itself (as `cause`) goes any further.
 */
function toProviderError(error: unknown): ProviderError {
  if (error instanceof APIConnectionTimeoutError) {
    return new ProviderError("provider_timeout", "The words service did not answer in time");
  }
  // A lost connection and an error in the middle of a stream have no status. Both are outages.
  const status: number | undefined = error instanceof APIError ? error.status : undefined;
  if (status === undefined) return new ProviderError("provider_unavailable", "The words service could not be reached");
  return isOutage(status)
    ? new ProviderError("provider_unavailable", `The words service is not available (status ${status})`)
    : new ProviderError("provider_error", `The words service did not take the request (status ${status})`);
}

/** The key is read and the client made on the first call, so building an adapter needs neither. */
export function createAsk(options: { apiKey: () => string | null; fetch?: typeof fetch }): Ask {
  let client: Anthropic | undefined;

  function getClient(): Anthropic {
    if (client) return client;
    const apiKey = options.apiKey();
    if (!apiKey) throw new ProviderError("provider_error", "ANTHROPIC_API_KEY is not set");
    return (client = openClient(apiKey, options.fetch));
  }

  return async (request) => {
    const opened = getClient();
    try {
      const { message, requestId } = await send(opened, request);
      return toReply(message, requestId);
    } catch (error) {
      throw toProviderError(error);
    }
  };
}
