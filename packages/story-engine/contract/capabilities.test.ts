import { capability } from "@swistory/shared/db/values";
import { CAPABILITY_METHODS, madeFileSchema } from ".";

const plan = (count: number) => Array.from({ length: count }, () => "word").join(" ");

describe("the capabilities", () => {
  it("each has the methods the design names", () => {
    const methods = Object.fromEntries(Object.entries(CAPABILITY_METHODS).map(([name, all]) => [name, Object.keys(all)]));
    expect(methods).toEqual({
      story_plan: ["suggestIdeas", "ideaFromChoices", "writePlan"],
      story: ["writeStory"],
      rewrite: ["rewritePage"],
      faithfulness: ["check"],
      picture: ["characterReference", "pagePicture", "coverArt"],
      picture_check: ["check"],
      voice: ["narrate"],
      screen: ["check"],
    });
    expect(Object.keys(methods)).toEqual(capability.options);
  });
});

describe("the plan", () => {
  const { output } = CAPABILITY_METHODS.story_plan.writePlan;
  const ready = {
    outcome: "ready",
    plan: plan(60),
    scriptureRef: "Luke 15:3-7",
    value: null,
    suggestedStyleIds: ["soft-watercolor", "flat-pastel"],
  };

  it("has three outcomes", () => {
    expect(output.safeParse(ready).success).toBe(true);
    expect(output.safeParse({ outcome: "no_match", nearestRefs: ["Luke 15:3-7", "Jonah 1:17"] }).success).toBe(true);
    expect(output.safeParse({ outcome: "declined", reason: "Let us pick a gentler story." }).success).toBe(true);
  });

  it("is 60 to 110 words, with a reference or a value and two different styles", () => {
    expect(output.safeParse({ ...ready, plan: plan(59) }).success).toBe(false);
    expect(output.safeParse({ ...ready, plan: plan(110) }).success).toBe(true);
    expect(output.safeParse({ ...ready, plan: plan(111) }).success).toBe(false);
    expect(output.safeParse({ ...ready, value: "honesty" }).success).toBe(false);
    expect(output.safeParse({ ...ready, scriptureRef: null }).success).toBe(false);
    expect(output.safeParse({ ...ready, suggestedStyleIds: ["clay-3d", "clay-3d"] }).success).toBe(false);
  });
});

describe("the story's input", () => {
  const { input } = CAPABILITY_METHODS.story.writeStory;
  const base = { plan: "A plan.", ageBand: "3-5", pageCount: 6 };

  it("carries the passage for a Bible story and none for a character-building one", () => {
    const passage = { scriptureRef: "Luke 15:3-7", passageText: "The words from the lookup." };
    expect(input.safeParse({ ...base, kind: "bible", ...passage }).success).toBe(true);
    expect(input.safeParse({ ...base, kind: "bible", scriptureRef: null, passageText: null }).success).toBe(false);
    expect(input.safeParse({ ...base, kind: "bible", ...passage, passageText: null }).success).toBe(false);
    expect(input.safeParse({ ...base, kind: "character", scriptureRef: null, passageText: null }).success).toBe(true);
    expect(input.safeParse({ ...base, kind: "character", ...passage }).success).toBe(false);
  });
});

describe("the rewrite's input", () => {
  it("names a page the book has", () => {
    const { input } = CAPABILITY_METHODS.rewrite.rewritePage;
    const base = { kind: "bible", ageBand: "3-5", pages: ["One.", "Two."] };
    expect(input.safeParse({ ...base, pageNumber: 2 }).success).toBe(true);
    expect(input.safeParse({ ...base, pageNumber: 3 }).success).toBe(false);
  });
});

describe("a made file", () => {
  it("is on a secure address, or is one of the sample's", () => {
    const file = { mimeType: "image/png", width: 4, height: 3 };
    expect(madeFileSchema.safeParse({ ...file, url: "https://files.example/a.png" }).success).toBe(true);
    expect(madeFileSchema.safeParse({ ...file, url: "mock:sample/cover.png" }).success).toBe(true);
    for (const url of ["http://files.example/a.png", "file:///etc/passwd", "mock:other/a.png", "cover.png"]) {
      expect(madeFileSchema.safeParse({ ...file, url }).success, url).toBe(false);
    }
  });
});
