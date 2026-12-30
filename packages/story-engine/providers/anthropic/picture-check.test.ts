import { readSampleFile } from "../../sample/sample-files";
import { pictureCheckPrompt } from "../../prompts";
import type { Ask, AskReply } from "./ask";
import { createPictureCheck } from "./picture-check";
import { playing, recorded } from "./testing";

const MODEL = "claude-haiku-5-5";
const picture = { url: "mock:sample/page-1.png", mimeType: "image/png" };
const address = "https://files.example/a.png?token=secret";
/** The most bytes whose base64 is 5 MiB of characters. */
const MOST_BYTES = (5 * 1024 * 1024 * 3) / 4;

const answering = (answer: unknown): AskReply => ({
  ending: "answered",
  usage: { inputTokens: 1, outputTokens: 1 },
  model: MODEL,
  requestId: null,
  answer,
  content: [],
});

function check(replies: AskReply[], input = picture, context = {}) {
  const ask = playing(...replies);
  return { ask, result: createPictureCheck(ask, MODEL).check({ picture: input }, context) };
}

const bytesAt = (...bytes: ConstructorParameters<typeof Response>) =>
  vi.stubGlobal("fetch", async () => new Response(...bytes));

async function thrownBy(work: Promise<unknown>): Promise<Error> {
  try {
    await work;
  } catch (error) {
    return error as Error;
  }
  throw new Error("Nothing was thrown");
}

afterEach(() => void vi.unstubAllGlobals());

describe("the picture check", () => {
  it("sends the file's bytes with the prompt, and no address", async () => {
    const { ask, result } = check([recorded("picture-safe")]);
    await result;

    const { system, message } = pictureCheckPrompt();
    const data = Buffer.from((await readSampleFile("sample/page-1.png")).bytes).toString("base64");
    expect(ask.requests).toHaveLength(1);
    expect(ask.requests[0]).toMatchObject({ model: MODEL, effort: "low", system, maxTokens: 16_000 });
    expect(ask.requests[0]!.messages).toEqual([
      { role: "user", text: message, picture: { mimeType: "image/png", data } },
    ]);
    expect(JSON.stringify(ask.requests[0]!.messages)).not.toContain("mock:");
  });

  it("reads a picture at an address, and sends none of the address", async () => {
    bytesAt(new Uint8Array([1, 2, 3]));
    const { ask, result } = check([recorded("picture-safe")], { url: address, mimeType: "image/jpeg" });
    await result;

    expect(ask.requests[0]!.messages[0]).toMatchObject({ picture: { mimeType: "image/jpeg", data: "AQID" } });
    expect(JSON.stringify(ask.requests[0]!.messages)).not.toContain("files.example");
  });

  it("answers safe", async () => {
    expect((await check([recorded("picture-safe")]).result).output).toEqual({ safe: true, reasons: [] });
  });

  it("answers safe with no reasons, whatever came with it", async () => {
    const { result } = check([answering({ safe: true, reasons: ["A calm scene."] })]);
    expect((await result).output).toEqual({ safe: true, reasons: [] });
  });

  it("answers not safe with its reasons", async () => {
    expect((await check([recorded("picture-not-safe")]).result).output).toEqual({
      safe: false,
      reasons: ["A soldier's sword is striking a man."],
    });
  });

  it("drops blank reasons, and stays not safe with none left", async () => {
    const some = check([answering({ safe: false, reasons: ["", "Blood.", "  "] })]);
    expect((await some.result).output).toEqual({ safe: false, reasons: ["Blood."] });
    const none = check([answering({ safe: false, reasons: [" "] })]);
    expect((await none.result).output).toEqual({ safe: false, reasons: [] });
    expect(none.ask.requests).toHaveLength(1);
  });

  it.each([
    ["no safe", { reasons: [] }],
    ["a safe that is a word", { safe: "yes", reasons: [] }],
    ["a reason past 500 characters", { safe: false, reasons: ["a".repeat(501)] }],
  ])("asks once more for an answer with %s, with the picture, and pays for both", async (_, answer) => {
    const { ask, result } = check([answering(answer), recorded("picture-safe")]);

    const { output, costUsd } = await result;
    expect(output).toEqual({ safe: true, reasons: [] });
    expect(ask.requests).toHaveLength(2);
    expect(ask.requests[1]!.messages[0]).toEqual(ask.requests[0]!.messages[0]);
    expect(costUsd).toBeCloseTo((1801 * 0.1 + 41 * 0.5) / 1_000_000, 12);
  });

  it("two answers that do not fit are invalid_output, never a pass", async () => {
    const { ask, result } = check([answering({}), answering({})]);

    await expect(result).rejects.toMatchObject({ code: "invalid_output" });
    expect(ask.requests).toHaveLength(2);
  });

  it("a refusal to look is not safe, with no reason", async () => {
    const refused: AskReply = {
      ending: "refused",
      usage: { inputTokens: 1, outputTokens: 0 },
      model: MODEL,
      requestId: null,
    };
    expect((await check([refused]).result).output).toEqual({ safe: false, reasons: [] });
  });

  it("a job that has ended sends nothing", async () => {
    const { ask, result } = check([recorded("picture-safe")], picture, { signal: AbortSignal.abort() });

    await expect(result).rejects.toMatchObject({ code: "job_ended" });
    expect(ask.requests).toEqual([]);
  });

  it("the time allowed covers the asking", async () => {
    const ask: Ask = () => new Promise(() => {});
    const result = createPictureCheck(ask, MODEL).check({ picture }, { timeoutMs: 20 });

    await expect(result).rejects.toMatchObject({ code: "provider_timeout" });
  });
});

describe("a picture that cannot be checked", () => {
  async function refusedUnasked(input = picture) {
    const { ask, result } = check([recorded("picture-safe")], input);
    const error = await thrownBy(result);
    expect(error.name).toBe("ProviderError");
    expect(error.cause).toBeUndefined();
    expect(ask.requests).toEqual([]);
    return error;
  }

  it("takes a picture at the limit", async () => {
    bytesAt(new Uint8Array(MOST_BYTES));
    const { result } = check([recorded("picture-safe")], { url: address, mimeType: "image/png" });

    expect((await result).output.safe).toBe(true);
  });

  it.each([
    ["over the limit", MOST_BYTES + 1],
    ["empty", 0],
  ])("is one that is %s", async (_, size) => {
    bytesAt(new Uint8Array(size));

    expect(await refusedUnasked({ url: address, mimeType: "image/png" })).toMatchObject({ code: "provider_error" });
  });

  it.each(["image/svg+xml", "image/tiff", "audio/mpeg"])("is one of the type %s", async (mimeType) => {
    expect(await refusedUnasked({ ...picture, mimeType })).toMatchObject({ code: "provider_error" });
  });

  it.each(["image/jpeg", "image/png", "image/webp", "image/gif"])("is not one of the type %s", async (mimeType) => {
    const { result } = check([recorded("picture-safe")], { ...picture, mimeType });

    expect((await result).output.safe).toBe(true);
  });

  it("is one that is not there, and the error keeps the address to itself", async () => {
    bytesAt("", { status: 404 });

    const error = await refusedUnasked({ url: address, mimeType: "image/png" });
    expect(error).toMatchObject({ code: "provider_error" });
    expect(error.message).not.toMatch(/secret|files\.example/);
  });

  it.each(["secret-that-is-no-address", "mock:sample/secret.png"])(
    "is one at %s, and the error keeps the address to itself",
    async (url) => {
      const error = await refusedUnasked({ url, mimeType: "image/png" });

      expect(error.message).not.toContain("secret");
    },
  );

  it("a lost connection is worth another try, and says nothing of its own", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError(`could not reach ${address}`)));

    const error = await refusedUnasked({ url: address, mimeType: "image/png" });
    expect(error).toMatchObject({ code: "provider_unavailable" });
    expect(error.message).not.toMatch(/secret|files\.example/);
  });
});
