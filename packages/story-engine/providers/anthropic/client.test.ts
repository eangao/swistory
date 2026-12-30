import { z } from "zod";
import type { AskRequest } from "./ask";
import { createAsk } from "./client";
import { withinTime } from "../within-time";

const KEY = "test-key";
const SECRET = "SECRET prompt words";

const thinking = { type: "thinking", thinking: "", signature: "signed" };
const text = (words: string) => ({ type: "text", text: words, citations: null });

function message(over: Record<string, unknown> = {}) {
  return {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-6",
    content: [thinking, text('{"a":1}')],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 12, output_tokens: 34 },
    ...over,
  };
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "request-id": "req_1", ...headers },
  });
}

/** An error as the service sends it. The wait before the retry is cut short to keep the tests quick. */
function failure(status: number) {
  return json({ type: "error", error: { type: "some_error", message: SECRET } }, status, { "retry-after-ms": "1" });
}

function events(list: { type: string }[]) {
  const body = list.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
  return new Response(body, { headers: { "content-type": "text/event-stream", "request-id": "req_1" } });
}

const start = {
  type: "message_start",
  message: message({ content: [], stop_reason: null, usage: { input_tokens: 12, output_tokens: 1 } }),
};

/** The events of an answer that thinks, then writes its words in two parts. */
function streamed(stopReason: string) {
  return events([
    start,
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "signed" } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: text("") },
    { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: '{"a"' } },
    { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: ":1}" } },
    { type: "content_block_stop", index: 1 },
    {
      type: "message_delta",
      delta: { stop_reason: stopReason, stop_sequence: null },
      usage: { output_tokens: 34 },
    },
    { type: "message_stop" },
  ] as { type: string }[]);
}

const request: AskRequest = {
  model: "claude-opus-5-6",
  effort: "high",
  system: "The rules.",
  messages: [{ role: "user", text: "The question." }],
  shape: z.object({ a: z.number(), inner: z.object({ b: z.string().max(5) }).nullable() }),
  maxTokens: 16_000,
};

/** A client whose requests go to `answer`, and the requests it made. */
function open(answer: () => Response | Promise<Response>) {
  const sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const fakeFetch: typeof fetch = async (url, init) => {
    sent.push({
      url: String(url),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    });
    return answer();
  };
  return { ask: createAsk({ apiKey: () => KEY, fetch: fakeFetch }), sent };
}

async function thrownBy(work: Promise<unknown>): Promise<Error> {
  try {
    await work;
  } catch (error) {
    return error as Error;
  }
  throw new Error("Nothing was thrown");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("what is sent", () => {
  it("is the model, the room, the prompt, the effort, and the shape", async () => {
    const { ask, sent } = open(() => json(message()));
    await ask(request);

    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toMatchObject({
      model: "claude-opus-5-6",
      max_tokens: 16_000,
      system: "The rules.",
      messages: [{ role: "user", content: "The question." }],
      output_config: {
        effort: "high",
        format: {
          type: "json_schema",
          schema: { type: "object", additionalProperties: false, required: ["a", "inner"] },
        },
      },
    });
    // The service refuses this keyword as a rule of its own.
    expect(JSON.stringify(sent[0]!.body)).not.toContain('"maxLength":');
  });

  it("sends a picture first and then the words, and words alone as they are", async () => {
    const { ask, sent } = open(() => json(message()));
    await ask({
      ...request,
      messages: [{ role: "user", text: "The question.", picture: { mimeType: "image/png", data: "AQID" } }],
    });
    await ask(request);

    expect(sent[0]!.body.messages).toEqual([
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/png", data: "AQID" } },
          { type: "text", text: "The question." },
        ],
      },
    ]);
    expect(sent[1]!.body.messages).toEqual([{ role: "user", content: "The question." }]);
  });

  it.each([false, true])("has no setting these models refuse and no beta (stream: %s)", async (stream) => {
    const { ask, sent } = open(() => (stream ? streamed("end_turn") : json(message())));
    await ask({ ...request, stream });

    for (const name of ["temperature", "top_p", "top_k", "thinking", "fallbacks", "tools"]) {
      expect(sent[0]!.body).not.toHaveProperty(name);
    }
    expect(sent[0]!.headers.has("anthropic-beta")).toBe(false);
  });

  it("gives an earlier answer back unchanged, its thinking and signature too", async () => {
    const { ask, sent } = open(() => json(message()));
    const first = await ask(request);
    if (first.ending !== "answered") throw new Error("Not answered");
    await ask({
      ...request,
      messages: [...request.messages, { role: "assistant", content: first.content }, { role: "user", text: "Again." }],
    });

    expect(sent[1]!.body.messages).toEqual([
      { role: "user", content: "The question." },
      { role: "assistant", content: [thinking, text('{"a":1}')] },
      { role: "user", content: "Again." },
    ]);
  });

  it("carries only the key it was given, to the service's own address, whatever the environment holds", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "other-key");
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "other-token");
    vi.stubEnv("ANTHROPIC_BASE_URL", "https://elsewhere.example.com");
    vi.stubEnv("ANTHROPIC_CUSTOM_HEADERS", "Authorization: Bearer other\nX-Api-Key: other\nanthropic-beta: other");
    const { ask, sent } = open(() => json(message()));
    await ask(request);

    expect(new URL(sent[0]!.url).origin).toBe("https://api.anthropic.com");
    expect(sent[0]!.headers.get("authorization")).toBe(`Bearer ${KEY}`);
    expect(JSON.stringify([...sent[0]!.headers])).not.toContain("other");
  });
});

describe("how an answer ends", () => {
  const usage = { inputTokens: 12, outputTokens: 34 };

  it.each([false, true])("answered: the parsed answer and every block (stream: %s)", async (stream) => {
    const { ask, sent } = open(() => (stream ? streamed("end_turn") : json(message())));

    expect(await ask({ ...request, stream })).toEqual({
      ending: "answered",
      answer: { a: 1 },
      content: [thinking, text('{"a":1}')],
      usage,
      model: "claude-opus-5-6",
      requestId: "req_1",
    });
    expect(sent[0]!.body.stream ?? false).toBe(stream);
  });

  it("refused, even with half an answer in the text", async () => {
    const { ask } = open(() => json(message({ stop_reason: "refusal", content: [text('{"a":')] })));

    expect(await ask(request)).toEqual({ ending: "refused", usage, model: "claude-opus-5-6", requestId: "req_1" });
  });

  it.each([
    ["out of room", { stop_reason: "max_tokens" }],
    ["the shape could not be held", { stop_reason: "schema_enforcement_failed" }],
    ["out of context", { stop_reason: "model_context_window_exceeded" }],
    ["paused", { stop_reason: "pause_turn" }],
    ["no text block", { content: [thinking] }],
    ["text that is not JSON", { content: [text("Here it is:")] }],
  ])("no answer: %s", async (_case, over) => {
    const { ask } = open(() => json(message(over)));

    expect(await ask(request)).toEqual({ ending: "no_answer", usage, model: "claude-opus-5-6", requestId: "req_1" });
  });

  it("no answer when a stream runs out of room", async () => {
    const { ask } = open(() => streamed("max_tokens"));

    expect(await ask({ ...request, stream: true })).toMatchObject({ ending: "no_answer", usage });
  });
});

describe("what is thrown", () => {
  function expectOwnWords(error: Error) {
    expect(error.message).not.toContain("SECRET");
    expect(error.cause).toBeUndefined();
  }

  it.each([
    [429, "provider_unavailable"],
    [500, "provider_unavailable"],
    [529, "provider_unavailable"],
    [408, "provider_unavailable"],
    [409, "provider_unavailable"],
    [400, "provider_error"],
    [401, "provider_error"],
    [403, "provider_error"],
    [404, "provider_error"],
    [413, "provider_error"],
  ])("status %i is %s", async (status, code) => {
    const { ask } = open(() => failure(status));
    const error = await thrownBy(ask(request));

    expect(error).toMatchObject({ name: "ProviderError", code });
    expect(error.message).toContain(String(status));
    expectOwnWords(error);
  });

  it("a lost connection is provider_unavailable", async () => {
    const { ask } = open(() => Promise.reject(new TypeError(SECRET)));
    const error = await thrownBy(ask(request));

    expect(error).toMatchObject({ name: "ProviderError", code: "provider_unavailable" });
    expectOwnWords(error);
  });

  it("an overload in the middle of a stream is provider_unavailable", async () => {
    const overloaded = { type: "error", error: { type: "overloaded_error", message: SECRET } };
    const { ask } = open(() => events([start, overloaded]));
    const error = await thrownBy(ask({ ...request, stream: true }));

    expect(error).toMatchObject({ name: "ProviderError", code: "provider_unavailable" });
    expectOwnWords(error);
  });

  it("the SDK's own timeout is provider_timeout", async () => {
    const { ask } = open(() => Promise.reject(new Error("Connect timed out")));

    expect(await thrownBy(ask(request))).toMatchObject({ name: "ProviderError", code: "provider_timeout" });
  });

  it("a server error is tried once more and no more", async () => {
    const { ask, sent } = open(() => failure(500));
    await thrownBy(ask(request));

    expect(sent).toHaveLength(2);
  });

  it("a wait longer than the time allowed ends on time, with no call after it", async () => {
    vi.useFakeTimers();
    const { ask, sent } = open(() => json({ type: "error" }, 429, { "retry-after": "3600" }));
    const work = thrownBy(withinTime({ timeoutMs: 1000 }, 5000, (signal) => ask({ ...request, signal })));

    await vi.advanceTimersByTimeAsync(1000);
    expect(await work).toMatchObject({ code: "provider_timeout" });

    await vi.advanceTimersByTimeAsync(2 * 3600 * 1000);
    expect(sent).toHaveLength(1);
  });
});

describe("the key", () => {
  it("is read on the first call, and with none the call names the variable and sends nothing", async () => {
    const apiKey = vi.fn(() => null);
    const fakeFetch = vi.fn<typeof fetch>();
    const ask = createAsk({ apiKey, fetch: fakeFetch });
    expect(apiKey).not.toHaveBeenCalled();

    const error = await thrownBy(ask(request));
    expect(error).toMatchObject({ name: "ProviderError", code: "provider_error" });
    expect(error.message).toContain("ANTHROPIC_API_KEY");
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});
