import { lookUpPassage } from "../../bible";
import type { Translation } from "../../contract";
import { proveReference } from "./references";

describe("proveReference", () => {
  it.each([
    ["luke 15:3-7", "Luke 15:3-7"],
    ["Genesis 7:1-8:22", "Genesis 7:1-8:22"],
    ["Ephesians 4:32", "Ephesians 4:32"],
  ])("%s is found, in its tidy form", async (written, reference) => {
    expect(await proveReference(written)).toEqual({ found: true, reference });
  });

  it.each([
    ["Luke 99:1", "no such verse"],
    ["the lost sheep", "no such verse"],
    ["Genesis", "too long: choose one part of it"],
    ["Tobit 1:1", "not in the 66 books we use"],
  ])("%s is not found: %s", async (written, problem) => {
    expect(await proveReference(written)).toEqual({ found: false, problem });
  });

  // `absent` in bible/text/verse-counts.json.
  it.each<[string, Translation, Translation]>([
    ["Luke 17:36", "kjv", "web"],
    ["Romans 14:24", "web", "kjv"],
  ])("%s, which the %s has and the %s lacks, is not found", async (written, has, lacks) => {
    expect((await lookUpPassage(written, has)).found).toBe(true);
    expect((await lookUpPassage(written, lacks)).found).toBe(false);

    expect(await proveReference(written)).toEqual({ found: false, problem: "no such verse" });
  });

  it("a closing verse is one to three verses", async () => {
    expect(await proveReference("ephesians 4:32", { closing: true })).toEqual({
      found: true,
      reference: "Ephesians 4:32",
    });
    expect(await proveReference("Luke 15:3-7", { closing: true })).toEqual({
      found: false,
      problem: "must be one to three verses next to each other",
    });
  });
});
