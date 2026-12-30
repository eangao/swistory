import { CAPABILITY_METHODS, storyDraftSchemaFor, wordTimingsSchema, type StoryPlanResult } from "../../contract";
import { honestyDraft, sampleBook, sampleDraft } from "../../sample/book";
import { readMadeFile, resolveProvider } from "..";

const styleIds = ["soft-watercolor", "flat-pastel", "clay-3d"] as const;
const references = [{ url: "memory:books/1/a.png", mimeType: "image/png" }];

const writePlan = async (idea: string, kind: "bible" | "character" = "bible"): Promise<StoryPlanResult> =>
  (
    await resolveProvider("story_plan", {}).writePlan(
      { kind, idea, ageBand: "3-5", pageCount: 6, styleIds: [...styleIds] },
      {},
    )
  ).output;

const writeStory = async (kind: "bible" | "character", pageCount: 6 | 10 | 14) =>
  (
    await resolveProvider("story", {}).writeStory(
      {
        kind,
        plan: "A plan.",
        ageBand: "3-5",
        pageCount,
        scriptureRef: kind === "bible" ? "Luke 15:3-7" : null,
        passageText: kind === "bible" ? "The passage." : null,
      },
      {},
    )
  ).output;

const pagePicture = async (scene: string) =>
  (
    await resolveProvider("picture", {}).pagePicture(
      { scene, styleId: "soft-watercolor", ageBand: "3-5", references },
      {},
    )
  ).output;

const narrate = async (text: string) =>
  (await resolveProvider("voice", {}).narrate({ text, voiceId: "sample", language: "en" }, {})).output;

describe("the story plan", () => {
  it("gives three ideas of each kind, and one from the choices", async () => {
    for (const kind of ["bible", "character"] as const) {
      const { output } = await resolveProvider("story_plan", {}).suggestIdeas({ kind, ageBand: "6-8" }, {});
      expect(new Set(output.ideas).size).toBe(3);
      const one = await resolveProvider("story_plan", {}).ideaFromChoices({ kind, ageBand: "6-8" }, {});
      expect(CAPABILITY_METHODS.story_plan.ideaFromChoices.output.safeParse(one.output).success).toBe(true);
      expect(one).toMatchObject({ costUsd: 0, providerRequestId: null });
    }
  });

  it("writes a plan with a reference or a value, by its kind, and styles from the ones offered", async () => {
    const bible = await writePlan("the lost sheep story, make it gentle");
    expect(bible).toMatchObject({ outcome: "ready", scriptureRef: "Luke 15:3-7", value: null });
    expect(await writePlan("a girl who breaks a jar", "character")).toMatchObject({
      outcome: "ready",
      scriptureRef: null,
      value: "honesty",
    });
    if (bible.outcome !== "ready") throw new Error("not ready");
    for (const id of bible.suggestedStyleIds) expect(styleIds).toContain(id);
  });

  it("a dragon fits no passage, and a monster is declined", async () => {
    expect(await writePlan("the time Jesus rode a Dragon")).toMatchObject({ outcome: "no_match" });
    expect(await writePlan("a scary monster eats the bad kids", "character")).toMatchObject({ outcome: "declined" });
  });

  it("only a Bible idea can fit no passage", async () => {
    expect(await writePlan("a small dragon learns to share", "character")).toMatchObject({ outcome: "ready" });
  });
});

describe("the story", () => {
  it("is the sample's, or the honesty story's", async () => {
    expect(await writeStory("bible", 6)).toEqual(sampleDraft);
    expect(await writeStory("character", 6)).toEqual(honestyDraft);
  });

  it.each([10, 14] as const)("repeats its six pages in order to fill %i", async (count) => {
    const { pages } = await writeStory("bible", count);
    expect(pages).toHaveLength(count);
    expect(pages[6]).toEqual(sampleDraft.pages[0]);
    expect(pages[9]).toEqual(sampleDraft.pages[3]);
    expect(storyDraftSchemaFor({ kind: "bible", ageBand: "3-5", pageCount: count }).safeParse(await writeStory("bible", count)).success).toBe(true);
  });

  it("a rewrite is new words that fit every band, for any page, and again for the rewritten one", async () => {
    for (const draft of [sampleDraft, honestyDraft]) {
      let pages = draft.pages.map((page) => page.text);
      for (let round = 0; round < 2; round++) {
        for (const pageNumber of [1, 2, 3, 4, 5, 6]) {
          const { output } = await resolveProvider("rewrite", {}).rewritePage(
            { kind: draft.kind, ageBand: "3-5", pages, pageNumber },
            {},
          );
          expect(output.text).not.toBe(pages[pageNumber - 1]);
          expect(output.text.split(/\s+/).length).toBeLessThanOrEqual(25);
          pages = pages.map((text, index) => (index === pageNumber - 1 ? output.text : text));
        }
      }
    }
  });

  it("the faithfulness check has one note, on page 2", async () => {
    const { output } = await resolveProvider("faithfulness", {}).check(
      { scriptureRef: "Luke 15:3-7", passageText: "The passage.", pages: ["One.", "Two."] },
      {},
    );
    expect(output).toEqual([{ pageNumber: 2, note: expect.any(String) }]);
  });
});

describe("the pictures", () => {
  it("are the sample's, page by page, for both stories", async () => {
    for (const draft of [sampleDraft, honestyDraft]) {
      const urls = [];
      for (const page of draft.pages) urls.push((await pagePicture(page.illustrationPrompt)).url);
      expect(urls).toEqual([1, 2, 3, 4, 5, 6].map((n) => `mock:sample/page-${n}.png`));
    }
  });

  it("a scene the grown-up changed still gets a picture", async () => {
    expect((await pagePicture("A boat on a lake.")).url).toMatch(/^mock:sample\/page-\d\.png$/);
  });

  it("each character has its own reference, and the cover its own art", async () => {
    const picture = resolveProvider("picture", {});
    const urls = [];
    for (const character of sampleDraft.characters) {
      urls.push((await picture.characterReference({ character, styleId: "clay-3d" }, {})).output.url);
    }
    expect(urls).toEqual(["mock:sample/the-shepherd.png", "mock:sample/the-little-sheep.png"]);
    const cover = await picture.coverArt(
      { scene: "A hill.", styleId: "clay-3d", ageBand: "3-5", references, titlePosition: "top" },
      {},
    );
    expect(cover.output.url).toBe("mock:sample/cover.png");
  });

  it("pass the safety check", async () => {
    const { output } = await resolveProvider("picture_check", {}).check({ picture: references[0]! }, {});
    expect(output).toEqual({ safe: true, reasons: [] });
  });
});

describe("the voice", () => {
  it("reads the sample's words with the sample's own timings", async () => {
    const page = sampleBook.pages[2]!;
    const made = await narrate(page.text);
    expect(made.audio.url).toBe("mock:sample/page-3.mp3");
    expect(made).toMatchObject({ durationMs: page.narrations[0]!.durationMs, words: page.narrations[0]!.words });
  });

  it("gives any other words a timing each, inside the sound it returns", async () => {
    for (const text of ["Hello.", honestyDraft.pages[3]!.text, Array(90).fill("word").join(" ")]) {
      const made = await narrate(text);
      expect(made.words.map((word) => word.text)).toEqual(text.split(/\s+/));
      expect(wordTimingsSchema.safeParse(made.words).success).toBe(true);
      expect(made.words.at(-1)!.endMs).toBeLessThanOrEqual(made.durationMs);
    }
  });
});

describe("the screen", () => {
  it("allows everything but a monster", async () => {
    const screen = resolveProvider("screen", {});
    expect((await screen.check({ text: "the lost sheep" }, {})).output).toEqual({ allowed: true, reason: null });
    expect((await screen.check({ text: "a MONSTER" }, {})).output).toEqual({ allowed: false, reason: expect.any(String) });
  });
});

describe("failure and delay", () => {
  const text = { text: "the lost sheep" };

  it("mock:fail is an outage, worth another try; mock:refuse is a refusal, which is not", async () => {
    const fail = resolveProvider("rewrite", { PROVIDER_REWRITE: "mock:fail" });
    const input = { kind: "bible", ageBand: "3-5", pages: ["One."], pageNumber: 1 } as const;
    await expect(fail.rewritePage({ ...input, pages: [...input.pages] }, {})).rejects.toMatchObject({
      code: "provider_unavailable",
      retryable: true,
    });
    const refuse = resolveProvider("screen", { PROVIDER_SCREEN: "mock:refuse" });
    await expect(refuse.check(text, {})).rejects.toMatchObject({ code: "provider_refused", retryable: false });
  });

  describe("mock:slow", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    const slow = () => resolveProvider("screen", { PROVIDER_SCREEN: "mock:slow" });

    it("answers after about two seconds", async () => {
      const done = vi.fn();
      const call = slow().check(text, {}).then(done);
      await vi.advanceTimersByTimeAsync(1900);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      await call;
      expect(done).toHaveBeenCalled();
    });

    it("stops when it has had its time", async () => {
      const call = expect(slow().check(text, { timeoutMs: 500 })).rejects.toMatchObject({ code: "provider_timeout" });
      await vi.advanceTimersByTimeAsync(600);
      await call;
    });

    it("stops when the job is cancelled, before or during the call", async () => {
      await expect(slow().check(text, { signal: AbortSignal.abort() })).rejects.toMatchObject({ code: "job_ended" });
      const cancel = new AbortController();
      const call = expect(slow().check(text, { signal: cancel.signal })).rejects.toMatchObject({ code: "job_ended" });
      cancel.abort();
      await call;
    });
  });

  it("an input that does not fit the contract is the caller's error, not an outage", async () => {
    const rewrite = resolveProvider("rewrite", {});
    await expect(
      rewrite.rewritePage({ kind: "bible", ageBand: "3-5", pages: ["One."], pageNumber: 2 }, {}),
    ).rejects.toMatchObject({ code: "provider_error" });
  });
});

describe("readMadeFile", () => {
  it("reads a mock's file from the sample", async () => {
    const bytes = await readMadeFile(await pagePicture(sampleDraft.pages[0]!.illustrationPrompt));
    expect([...bytes.slice(1, 4)]).toEqual([..."PNG"].map((letter) => letter.charCodeAt(0)));
  });

  describe("from an address", () => {
    afterEach(() => void vi.unstubAllGlobals());
    const file = { url: "https://files.example/a.png?token=secret", mimeType: "image/png", width: 4, height: 3 };

    it("fetches it", async () => {
      vi.stubGlobal("fetch", async () => new Response(new Uint8Array([1, 2])));
      expect([...(await readMadeFile(file))]).toEqual([1, 2]);
    });

    it("an outage is worth another try, a missing file is not, and neither says the address", async () => {
      vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
      await expect(readMadeFile(file)).rejects.toMatchObject({ code: "provider_unavailable" });
      vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
      await expect(readMadeFile(file)).rejects.toMatchObject({
        code: "provider_error",
        message: expect.not.stringContaining("secret"),
      });
    });

    it("a fetch that fails keeps what it said to itself, since that can hold the address", async () => {
      vi.stubGlobal("fetch", async () => {
        throw new TypeError(`fetch failed for ${file.url}`, { cause: new Error(file.url) });
      });
      const error = await readMadeFile(file).catch((thrown: unknown) => thrown as Error);

      expect(error).toMatchObject({ code: "provider_unavailable", message: "A made file could not be read" });
      expect((error as Error).cause).toBeUndefined();
    });

    it("a read that was stopped says that the job ended", async () => {
      vi.stubGlobal("fetch", async () => {
        throw new TypeError(file.url);
      });
      await expect(readMadeFile(file, { signal: AbortSignal.abort() })).rejects.toMatchObject({ code: "job_ended" });
    });
  });
});
