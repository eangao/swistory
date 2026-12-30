import { readdirSync, readFileSync } from "node:fs";
import { createDraw } from "./client";
import type { DrawRequest } from "./draw";
import { playingQueue, type Answer } from "./testing";
import { withinTime } from "../within-time";

const KEY = "test-key";
const SECRET = "SECRET";
const ENDPOINT = "google/nano-banana-3/edit";
const QUEUE = "https://queue.fal.run/google/nano-banana-3/requests/req_recorded_picture";

const input = { prompt: `${SECRET} prompt`, image_urls: [`https://files.example.com/${SECRET}.png`], num_images: 1 };

/** An error as the service sends it, with words that must go no further. */
const failure =
  (status: number, type = "some_error"): Answer =>
  () =>
    Response.json({ message: SECRET, detail: [{ type, loc: ["body"], msg: SECRET }] }, { status, statusText: SECRET });

/** The two ways Node says that the connection was not there: with a code the package looks for, and without. */
const lost =
  (code?: string): Answer =>
  () =>
    Promise.reject(new TypeError("fetch failed", { cause: Object.assign(new Error(SECRET), { code }) }));

/** The answer has begun, and the connection drops before its end. */
const cutShort: Answer = () => {
  const dropped = new TypeError("terminated", { cause: Object.assign(new Error(SECRET), { code: "UND_ERR_SOCKET" }) });
  const body = new ReadableStream({ start: (controller) => controller.error(dropped) });
  return new Response(body, { headers: { "content-type": "application/json" } });
};

const notJson: Answer = () => new Response(`<p>${SECRET}</p>`, { headers: { "content-type": "text/html" } });
const says =
  (body: unknown): Answer =>
  () =>
    Response.json(body);

/** No answer until the request is aborted, as the real `fetch` does it. */
const hangs: Answer = (init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException(SECRET, "AbortError")), { once: true });
  });

/** A client on a service that gives these answers. */
function open(answers: Parameters<typeof playingQueue>[0] = {}, pollMs = 1) {
  const service = playingQueue(answers);
  const draw = createDraw({ apiKey: () => KEY, fetch: service.fetch, pollMs });
  const controller = new AbortController();
  const start = (over: Partial<DrawRequest> = {}) =>
    draw({ endpoint: ENDPOINT, input, signal: controller.signal, ...over });
  return { ...service, start, stop: () => controller.abort() };
}

async function thrownBy(work: Promise<unknown>): Promise<Error> {
  try {
    await work;
  } catch (error) {
    return error as Error;
  }
  throw new Error("Nothing was thrown");
}

function expectOwnWords(error: Error) {
  expect(error.name).toBe("ProviderError");
  expect(error.message).not.toMatch(/SECRET|https?:|fal\.run|recorded|test-key/);
  expect(error.cause).toBeUndefined();
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("what is sent", () => {
  it("is the input as given, to the model's queue, with nothing kept there", async () => {
    const { start, sentTo } = open();
    await start();

    expect(sentTo("submit")).toHaveLength(1);
    const [submit] = sentTo("submit");
    expect(submit).toMatchObject({ method: "POST", url: `https://queue.fal.run/${ENDPOINT}`, body: input });
    expect(submit!.headers.get("authorization")).toBe(`Key ${KEY}`);
    expect(submit!.headers.get("x-fal-store-io")).toBe("0");
    expect(JSON.parse(submit!.headers.get("x-fal-object-lifecycle-preference") ?? "null")).toEqual({
      expiration_duration_seconds: 3600,
    });
  });

  it("carries the key it was given, whatever the environment holds", async () => {
    vi.stubEnv("FAL_KEY", "other-key");
    const { start, sent } = open();
    await start();

    expect(sent.map(({ headers }) => headers.get("authorization"))).toEqual(sent.map(() => `Key ${KEY}`));
  });
});

describe("a picture", () => {
  it("is waited for, then answered with its size", async () => {
    const { start, sent } = open({ status: ["in-queue", "in-progress", "completed"] });

    expect(await start()).toEqual({
      picture: { url: "https://files.example.com/flux-3.jpg", mimeType: "image/jpeg", width: 2304, height: 1728 },
      requestId: "req_recorded_picture",
      costUsd: null,
    });
    expect(sent.map(({ step }) => step)).toEqual(["submit", "status", "status", "status", "result"]);
    expect(sent[1]!.url).toBe(`${QUEUE}/status?logs=0`);
    expect(sent[4]!.url).toBe(QUEUE);
  });

  it("has the cost the service reported, and no size when it gave none", async () => {
    const { start } = open({ result: ["nano-banana-3"] });

    expect(await start()).toEqual({
      picture: { url: "https://files.example.com/nano-banana-3.jpg", mimeType: "image/jpeg", width: null, height: null },
      requestId: "req_recorded_picture",
      costUsd: 0.25,
    });
  });

  const url = "https://files.example.com/a";
  it.each([
    ["no type", { url }, "image/jpeg"],
    ["a type that is no picture's", { url, content_type: "application/octet-stream" }, "image/jpeg"],
    ["another type", { url, content_type: "image/png" }, "image/png"],
    ["a width alone", { url, width: 4 }, "image/jpeg"],
    ["a size that is none", { url, width: 0, height: 3 }, "image/jpeg"],
  ])("is not lost to what is said about it: %s", async (_case, image, mimeType) => {
    const { start } = open({ result: [says({ images: [image], usage: { cost: "unknown" } })] });

    expect(await start()).toMatchObject({ picture: { url, mimeType, width: null, height: null }, costUsd: null });
  });
});

describe("the service's own flag for an unsafe picture", () => {
  const images = [{ url: "https://files.example.com/a.jpg" }];

  it.each<[string, object]>([
    ["the first", { images, has_nsfw_concepts: [true] }],
    ["another than the one we use", { images, has_nsfw_concepts: [false, true] }],
    ["one among odd values", { images, has_nsfw_concepts: [null, "no", true] }],
    ["a bad address", { images: [{ url: 7 }], has_nsfw_concepts: [true] }],
    ["no address", { images: [{}], has_nsfw_concepts: [true] }],
    ["no list of pictures", { has_nsfw_concepts: [true] }],
  ])("refuses the picture: %s", async (_case, body) => {
    const { start, sentTo } = open({ result: [says(body)] });
    const error = await thrownBy(start());

    expect(error).toMatchObject({ code: "provider_refused" });
    expectOwnWords(error);
    expect(sentTo("result")).toHaveLength(1);
    expect(sentTo("cancel")).toHaveLength(0);
  });

  it.each<[string, object]>([
    ["false", { has_nsfw_concepts: [false] }],
    ["absent", {}],
    ["null", { has_nsfw_concepts: null }],
    ["not a list", { has_nsfw_concepts: "unknown" }],
    ["an empty list", { has_nsfw_concepts: [] }],
    ["a list of odd values", { has_nsfw_concepts: [null, "no"] }],
  ])("does not lose the picture when it is %s", async (_case, flag) => {
    const { start } = open({ result: [says({ images, ...flag })] });

    expect(await start()).toMatchObject({ picture: { url: "https://files.example.com/a.jpg" } });
  });
});

describe("how it ends without a picture", () => {
  it.each<[string, Answer, string]>([
    ["its content rules", "content-policy", "provider_refused"],
    ["nothing was made", "no-media", "provider_refused"],
    ["an empty list", "no-pictures", "provider_refused"],
    ["another 422", "bad-input", "provider_error"],
    ["no list", says({ seed: 7 }), "invalid_output"],
    ["no address", says({ images: [{ width: 4, height: 3 }] }), "invalid_output"],
    ["an address that is not secure", says({ images: [{ url: "http://files.example.com/a.jpg" }] }), "invalid_output"],
    ["400", failure(400), "provider_error"],
    ["404", failure(404), "provider_error"],
  ])("%s, once and with no cancel, since it is over", async (_case, answer, code) => {
    const { start, sentTo } = open({ result: [answer] });
    const error = await thrownBy(start());

    expect(error).toMatchObject({ code });
    expectOwnWords(error);
    expect(sentTo("result")).toHaveLength(1);
    expect(sentTo("cancel")).toHaveLength(0);
  });

  it("is not lost over a second entry that is wrong", async () => {
    const images = [{ url: "https://files.example.com/a.jpg" }, { url: 7 }];
    const { start } = open({ result: [says({ images })] });

    expect(await start()).toMatchObject({ picture: { url: "https://files.example.com/a.jpg" } });
  });

  it("finds a refusal that is not the first thing the service says", async () => {
    const detail = [{ type: "some_error", msg: SECRET }, { msg: SECRET }, { type: "content_policy_violation" }];
    const { start } = open({ result: [() => Response.json({ detail }, { status: 422 })] });
    const error = await thrownBy(start());

    expect(error).toMatchObject({ code: "provider_refused" });
    expectOwnWords(error);
  });

  it("reads the reason of a request that failed, which the queue also calls completed", async () => {
    const { start } = open({ status: ["completed-with-error"], result: ["content-policy"] });

    expect(await thrownBy(start())).toMatchObject({ code: "provider_refused" });
  });

  it("reads the reason from the header when the body has none", async () => {
    const answer = () =>
      Response.json({ detail: SECRET }, { status: 422, headers: { "x-fal-error-type": "content_policy_violation" } });
    const { start } = open({ result: [answer] });

    expect(await thrownBy(start())).toMatchObject({ code: "provider_refused" });
  });
});

describe("a submit that fails is never sent again, there or anywhere else", () => {
  it.each<[string, Answer, string]>([
    ["400", failure(400), "provider_error"],
    ["401", failure(401), "provider_error"],
    ["402", failure(402), "provider_error"],
    ["403", failure(403), "provider_error"],
    ["404", failure(404), "provider_error"],
    ["422", failure(422), "provider_error"],
    ["422 for its content", failure(422, "content_policy_violation"), "provider_refused"],
    ["408", failure(408), "provider_unavailable"],
    ["429", failure(429), "provider_unavailable"],
    ["500", failure(500), "provider_unavailable"],
    ["502", failure(502), "provider_unavailable"],
    ["503", failure(503), "provider_unavailable"],
    ["504", failure(504), "provider_unavailable"],
    ["no connection", lost("ECONNREFUSED"), "provider_unavailable"],
    ["a connection that dropped", lost("ECONNRESET"), "provider_unavailable"],
    ["a lost connection with no code", lost(), "provider_unavailable"],
    ["an answer cut short", cutShort, "provider_unavailable"],
    ["an answer that is not JSON", notJson, "invalid_output"],
    ["an answer with no id", says({ status: "IN_QUEUE" }), "invalid_output"],
  ])("%s", async (_case, answer, code) => {
    const { start, sent } = open({ submit: [answer] });
    const error = await thrownBy(start());

    expect(error).toMatchObject({ code });
    expectOwnWords(error);
    expect(sent.map(({ url }) => url)).toEqual([`https://queue.fal.run/${ENDPOINT}`]);
  });

  it("says which status it was", async () => {
    const { start } = open({ submit: [failure(503)] });

    expect((await thrownBy(start())).message).toContain("503");
  });

  it("speaks in our own words when the package itself refuses the request", async () => {
    const { start, sent } = open();
    const error = await thrownBy(start({ endpoint: `https://${SECRET}.example.com/model` }));

    expect(error).toMatchObject({ code: "provider_error" });
    expectOwnWords(error);
    expect(sent).toHaveLength(0);
  });
});

describe("a paid picture is not lost to one bad read", () => {
  const badReads: [string, Answer][] = [
    ["500", failure(500)],
    ["503", failure(503)],
    ["429", failure(429)],
    ["a lost connection", lost("ECONNREFUSED")],
    ["an answer cut short", cutShort],
    ["an answer that is not JSON", notJson],
  ];

  it.each([...badReads, ["404", failure(404)] as [string, Answer]])("of its status: %s", async (_case, bad) => {
    const { start, sentTo } = open({ status: ["in-queue", bad, "in-progress", bad, "completed"] });

    expect(await start()).toMatchObject({ requestId: "req_recorded_picture" });
    expect(sentTo("status")).toHaveLength(5);
    expect(sentTo("submit")).toHaveLength(1);
    expect(sentTo("cancel")).toHaveLength(0);
  });

  it.each(badReads)("of its result: %s", async (_case, bad) => {
    const { start, sentTo } = open({ result: [bad, "flux-3"] });

    expect(await start()).toMatchObject({ requestId: "req_recorded_picture" });
    expect(sentTo("result")).toHaveLength(2);
    expect(sentTo("submit")).toHaveLength(1);
    expect(sentTo("cancel")).toHaveLength(0);
  });

  it.each(["status", "result"] as const)("of its %s: no answer at all", async (step) => {
    const soon = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => soon(20));
    const { start, sentTo } = open({ [step]: [hangs, step === "status" ? "completed" : "flux-3"] });

    expect(await start()).toMatchObject({ requestId: "req_recorded_picture" });
    expect(sentTo(step)).toHaveLength(2);
    expect(sentTo("cancel")).toHaveLength(0);
  });

  it("a bad read and then a refusal is a refusal, with nothing left to cancel", async () => {
    const { start, sentTo } = open({ result: [failure(503), "content-policy"] });

    expect(await thrownBy(start())).toMatchObject({ code: "provider_refused" });
    expect(sentTo("cancel")).toHaveLength(0);
  });

  it.each(["status", "result"] as const)("two in a row of its %s end it, and ask for the cancel", async (step) => {
    const { start, sent, sentTo } = open({ [step]: [failure(503), lost("ECONNREFUSED")] });
    const error = await thrownBy(start());

    expect(error).toMatchObject({ code: "provider_unavailable" });
    expectOwnWords(error);
    expect(sentTo(step)).toHaveLength(2);
    expect(sentTo("cancel").map(({ method, url }) => [method, url])).toEqual([["PUT", `${QUEUE}/cancel`]]);
    expect(new Set(sent.map(({ url }) => new URL(url).host))).toEqual(new Set(["queue.fal.run"]));
  });
});

describe("two bad reads of the status in a row", () => {
  it.each<[string, Answer, string]>([
    ["401", failure(401), "provider_error"],
    ["404", failure(404), "provider_error"],
    ["not JSON", notJson, "invalid_output"],
  ])("%s ends it, and asks for the cancel", async (_case, answer, code) => {
    const { start, sentTo } = open({ status: [answer] });
    const error = await thrownBy(start());

    expect(error).toMatchObject({ code });
    expectOwnWords(error);
    expect(sentTo("status")).toHaveLength(2);
    expect(sentTo("result")).toHaveLength(0);
    expect(sentTo("cancel")).toHaveLength(1);
  });
});

describe("when nobody waits any more", () => {
  it("nothing is sent if that was so before it began", async () => {
    const { start, stop, sent } = open();
    stop();

    expectOwnWords(await thrownBy(start()));
    expect(sent).toHaveLength(0);
  });

  it("stops between two looks, at once, and asks for the cancel", async () => {
    const { start, stop, sentTo } = open({ status: ["in-queue"] }, 60_000);
    const work = thrownBy(start());
    await vi.waitFor(() => expect(sentTo("status")).toHaveLength(1));
    stop();

    expectOwnWords(await work);
    expect(sentTo("status")).toHaveLength(1);
    expect(sentTo("cancel").map(({ method, url }) => [method, url])).toEqual([["PUT", `${QUEUE}/cancel`]]);
  });

  it.each(["status", "result"] as const)("stops in the middle of reading the %s, and does not read again", async (step) => {
    const { start, stop, sentTo } = open({ [step]: [hangs] }, 60_000);
    const work = thrownBy(start());
    await vi.waitFor(() => expect(sentTo(step)).toHaveLength(1));
    stop();

    expectOwnWords(await work);
    expect(sentTo(step)).toHaveLength(1);
    expect(sentTo("cancel")).toHaveLength(1);
  });

  it("cancels a request whose id comes too late, while the caller is already free", async () => {
    let answer!: (response: Response) => void;
    const late = new Promise<Response>((resolve) => (answer = resolve));
    const { start, sentTo } = open({ submit: [() => late] });
    const error = await thrownBy(withinTime({ timeoutMs: 5 }, 5000, (signal) => start({ signal })));

    expect(error).toMatchObject({ code: "provider_timeout" });
    expect(sentTo("cancel")).toHaveLength(0);

    answer(Response.json({ request_id: "req_recorded_picture", status: "IN_QUEUE" }));
    await vi.waitFor(() => expect(sentTo("cancel")).toHaveLength(1));
    expect(sentTo("status")).toHaveLength(0);
  });

  it.each<[string, Answer]>([
    ["it is already done", "already-completed"],
    ["the service is down", failure(503)],
    ["there is no connection", lost("ECONNREFUSED")],
  ])("a cancel that fails is quiet, and is not sent again: %s", async (_case, answer) => {
    const { start, stop, sentTo } = open({ status: ["in-queue"], cancel: [answer] }, 60_000);
    const work = thrownBy(start());
    await vi.waitFor(() => expect(sentTo("status")).toHaveLength(1));
    stop();

    expect(await work).toMatchObject({ code: "job_ended" });
    expect(sentTo("cancel")).toHaveLength(1);
  });

  it("a picture that came is never cancelled", async () => {
    const { start, stop, sentTo } = open();
    await start();
    stop();
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(sentTo("cancel")).toHaveLength(0);
  });
});

describe("the key", () => {
  it("is read on the first call, and with none the call names the variable and sends nothing", async () => {
    vi.stubEnv("FAL_KEY", "other-key");
    const apiKey = vi.fn(() => null);
    const { fetch, sent } = playingQueue();
    const draw = createDraw({ apiKey, fetch });
    expect(apiKey).not.toHaveBeenCalled();

    const error = await thrownBy(draw({ endpoint: ENDPOINT, input, signal: new AbortController().signal }));
    expect(error).toMatchObject({ code: "provider_error", message: "FAL_KEY is not set" });
    expect(sent).toHaveLength(0);
  });
});

describe("the recorded answers", () => {
  const folder = new URL("./recorded/", import.meta.url);

  it.each(readdirSync(folder))("%s holds only made-up addresses and no key", (file) => {
    const text = readFileSync(new URL(file, folder), "utf8");
    const hosts = [...text.matchAll(/https?:\/\/([^/"]+)/g)].map(([, host]) => host);

    for (const host of hosts) expect(host).toMatch(/\.example\.com$/);
    expect(text).not.toMatch(/@|fal\.|key/i);
  });
});
