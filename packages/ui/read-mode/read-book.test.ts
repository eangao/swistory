import { readFileSync } from "node:fs";
import type { BookView } from "@swistory/story-engine";
import { toReadBook } from "./read-book";
import { shepherdView } from "./test-books";

const read = (view: BookView, voiceId = "sample") => toReadBook(view, { voiceId });
const keys = (object: object) => Object.keys(object).sort();

/** Page 1 of the sample with its one narration copied into several voices. */
async function voices(list: { voiceId: string; stale: boolean }[]) {
  const view = await shepherdView();
  const page = view.pages[0]!;
  const made = page.narrations[0]!;
  page.narrations = list.map((voice) => ({
    ...made,
    ...voice,
    audio: { ...made.audio, url: `/voices/${voice.voiceId}.mp3` },
  }));
  return view;
}

const heard = (view: BookView, voiceId: string) => read(view, voiceId).pages[0]!.narration?.url ?? null;

describe("toReadBook", () => {
  it("has an exact list of fields", async () => {
    const book = read(await shepherdView());

    expect(keys(book)).toEqual([
      "ageBand",
      "closingVerseRef",
      "cover",
      "kind",
      "pages",
      "questions",
      "scriptureRef",
      "title",
      "translation",
      "value",
    ]);
    expect(keys(book.cover)).toEqual(["height", "url", "width"]);
    for (const page of book.pages) {
      expect(keys(page)).toEqual(["description", "narration", "pageNumber", "picture", "tap", "text"]);
      expect(keys(page.picture)).toEqual(["height", "url", "width"]);
      expect(keys(page.tap)).toEqual(["label", "spot"]);
      expect(keys(page.narration!)).toEqual(["url", "words"]);
      for (const word of page.narration!.words) expect(keys(word)).toEqual(["startMs", "text"]);
    }
  });

  it("nothing private is in it", async () => {
    const view = await shepherdView();
    view.faithfulness = [{ pageNumber: 1, note: "PRIVATE NOTE" }];

    const sent = JSON.stringify(read(view));

    const files = [
      view.cover.art!,
      ...view.characters.map((character) => character.reference!),
      ...view.pages.flatMap((page) => [page.picture!, ...page.narrations.map((narration) => narration.audio)]),
    ];
    const secrets = [
      "PRIVATE NOTE",
      view.ownerId,
      view.id,
      view.idea,
      view.storyPlan,
      view.cover.illustrationPrompt,
      ...view.characters.map((character) => character.description),
      ...view.pages.map((page) => page.tapTarget.object),
      ...files.map((file) => `"${file.key}"`),
    ];
    for (const secret of secrets) expect(sent).not.toContain(secret);
  });

  it("reads the sample", async () => {
    const view = await shepherdView();
    const book = read(view);

    expect(book).toMatchObject({
      title: "The Shepherd and the One Lost Sheep",
      kind: "bible",
      scriptureRef: "Luke 15:3-7",
      value: null,
      closingVerseRef: null,
      translation: "web",
      ageBand: "3-5",
      questions: view.questions,
      cover: { url: "/files/sample/cover.png", width: 1024, height: 768 },
    });
    expect(book.pages).toHaveLength(6);
    const third = book.pages[2]!;
    expect(third.pageNumber).toBe(3);
    expect(third.text).toBe(view.pages[2]!.text);
    expect(third.picture).toEqual({ url: "/files/sample/page-3.png", width: 1024, height: 768 });
    expect(third.tap).toEqual({ label: "the other sheep", spot: { x: 0.15, y: 0.71, radius: 0.09 } });
    expect(third.description).toBe(view.pages[2]!.illustrationPrompt);
    expect(third.narration?.url).toBe("/files/sample/page-3.mp3");
    expect(third.narration?.words).toHaveLength(14);
  });

  it("picks the asked voice", async () => {
    const view = await voices([
      { voiceId: "first", stale: false },
      { voiceId: "asked", stale: false },
    ]);

    expect(heard(view, "asked")).toBe("/voices/asked.mp3");
  });

  it("picks the first voice that is not stale when the asked one is missing", async () => {
    const view = await voices([
      { voiceId: "old", stale: true },
      { voiceId: "first", stale: false },
      { voiceId: "second", stale: false },
    ]);

    expect(heard(view, "asked")).toBe("/voices/first.mp3");
  });

  it("and when the asked one is stale", async () => {
    const view = await voices([
      { voiceId: "asked", stale: true },
      { voiceId: "first", stale: false },
    ]);

    expect(heard(view, "asked")).toBe("/voices/first.mp3");
  });

  it("has no narration when every one is stale", async () => {
    const view = await voices([
      { voiceId: "asked", stale: true },
      { voiceId: "other", stale: true },
    ]);

    expect(heard(view, "asked")).toBeNull();
  });

  it("and when there are none", async () => {
    expect(heard(await voices([]), "asked")).toBeNull();
  });

  it.each(["draft", "making", "failed", "in_review"] as const)(
    "refuses a book that is not approved: %s",
    async (state) => {
      const view = await shepherdView();
      view.state = state;

      expect(() => read(view)).toThrow(/not approved/);
    },
  );

  it("refuses a missing cover", async () => {
    const view = await shepherdView();
    view.cover.art = null;

    expect(() => read(view)).toThrow(/cover/);
  });

  it("refuses a missing page picture", async () => {
    const view = await shepherdView();
    view.pages[1]!.picture = null;

    expect(() => read(view)).toThrow(/page 2/);
  });

  it("comes from a file a server can call", () => {
    const source = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");

    for (const name of ["./index.ts", "./read-book.ts"]) expect(source(name)).not.toContain("use client");
    const imports = source("./read-book.ts").match(/^import .*@swistory\/story-engine.*$/gm) ?? [];
    expect(imports).not.toHaveLength(0);
    for (const line of imports) expect(line).toMatch(/^import type /);
  });
});
