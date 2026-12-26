import { newPart, progressSchema, readProgress, type Progress } from "./progress";

const good: Progress = {
  mode: "whole",
  parts: [newPart("story"), newPart("character", 1), newPart("cover"), newPart("page", 6), newPart("voice", 2)],
  voiceId: "sample",
  picturesStarted: false,
  chargedJobId: null,
  resumes: 0,
  changes: [{ position: 1, name: "The shepherd", description: "A kind shepherd in a brown robe." }],
};

describe("progress", () => {
  it("starts a part waiting, with no code", () => {
    expect(newPart("cover")).toEqual({ kind: "cover", number: null, state: "waiting", code: null });
  });

  it("reads a good progress", () => {
    expect(readProgress(good)).toEqual(good);
  });

  it.each([
    ["a page with no number", { kind: "page", number: null, state: "waiting", code: null }],
    ["a character with no number", { kind: "character", number: null, state: "waiting", code: null }],
    ["a cover with a number", { kind: "cover", number: 1, state: "waiting", code: null }],
    ["a story with a number", { kind: "story", number: 1, state: "waiting", code: null }],
    ["a check with a number", { kind: "check", number: 1, state: "waiting", code: null }],
    ["an unknown state", { kind: "page", number: 1, state: "drawing", code: null }],
    ["an unknown code", { kind: "page", number: 1, state: "failed", code: "oops" }],
  ])("refuses %s", (_name, part) => {
    expect(progressSchema.safeParse({ ...good, parts: [part] }).success).toBe(false);
    expect(() => readProgress({ ...good, parts: [part] })).toThrow();
  });
});
