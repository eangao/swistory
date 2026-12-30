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

describe("the church", () => {
  const { story_plan, story, rewrite, faithfulness, screen } = CAPABILITY_METHODS;
  const passage = { scriptureRef: "Luke 15:3-7", passageText: "The words from the lookup." };
  const inputs = {
    suggestIdeas: [story_plan.suggestIdeas.input, { kind: "bible", ageBand: "3-5" }],
    ideaFromChoices: [story_plan.ideaFromChoices.input, { kind: "bible", ageBand: "3-5" }],
    writePlan: [
      story_plan.writePlan.input,
      { kind: "bible", idea: "An idea.", ageBand: "3-5", pageCount: 6, styleIds: ["soft-watercolor", "flat-pastel"] },
    ],
    writeStory: [story.writeStory.input, { kind: "bible", plan: "A plan.", ageBand: "3-5", pageCount: 6, ...passage }],
    rewritePage: [rewrite.rewritePage.input, { kind: "bible", ageBand: "3-5", pages: ["One."], pageNumber: 1 }],
  } as const;

  it.each(Object.entries(inputs))("may be given to %s, and is never empty or long", (_, [input, asked]) => {
    expect(input.parse(asked)).not.toHaveProperty("church");
    expect(input.parse({ ...asked, church: "Catholic" })).toMatchObject({ church: "Catholic" });
    expect(input.safeParse({ ...asked, church: "a".repeat(80) }).success).toBe(true);
    expect(input.safeParse({ ...asked, church: "" }).success).toBe(false);
    expect(input.safeParse({ ...asked, church: "a".repeat(81) }).success).toBe(false);
  });

  it("is no part of either check", () => {
    const church = "Catholic";
    expect(faithfulness.check.input.parse({ ...passage, pages: ["One."], church })).not.toHaveProperty("church");
    expect(screen.check.input.parse({ text: "An idea.", church })).not.toHaveProperty("church");
  });
});

describe("how Jesus is shown, and who is in a picture", () => {
  const { picture, story } = CAPABILITY_METHODS;
  const file = { url: "https://files.example/a.png", mimeType: "image/png" };
  const drawn = { scene: "A hill.", styleId: "clay-3d", ageBand: "3-5", references: [file] };
  const inputs = {
    characterReference: [
      picture.characterReference.input,
      { character: { name: "Eli", description: "A tall man." }, styleId: "clay-3d" },
    ],
    pagePicture: [picture.pagePicture.input, drawn],
    coverArt: [picture.coverArt.input, { ...drawn, titlePosition: "top" }],
    writeStory: [
      story.writeStory.input,
      { kind: "character", plan: "A plan.", ageBand: "3-5", pageCount: 6, scriptureRef: null, passageText: null },
    ],
  } as const;

  it.each(Object.entries(inputs))("%s may be told how Jesus is shown, by one of three choices", (_, [input, asked]) => {
    expect(input.parse(asked)).not.toHaveProperty("jesus");
    for (const jesus of ["face", "no-face", "not-drawn"]) {
      expect(input.parse({ ...asked, jesus })).toMatchObject({ jesus });
    }
    for (const jesus of ["far", "", null]) expect(input.safeParse({ ...asked, jesus }).success).toBe(false);
  });

  it.each(["characterReference", "pagePicture", "coverArt"] as const)("%s may be told the kind of story", (method) => {
    const [input, asked] = inputs[method];
    expect(input.parse(asked)).not.toHaveProperty("kind");
    expect(input.parse({ ...asked, kind: "bible" })).toMatchObject({ kind: "bible" });
    expect(input.safeParse({ ...asked, kind: "poem" }).success).toBe(false);
  });

  it.each(["pagePicture", "coverArt"] as const)("%s may be told who is in each picture", (method) => {
    const [input, asked] = inputs[method];
    const named = { ...file, name: "Eli", description: "A tall man." };
    expect(input.parse({ ...asked, references: [named, file] }).references).toEqual([named, file]);
    expect(input.safeParse({ ...asked, references: [{ ...named, name: "" }] }).success).toBe(false);
    expect(input.safeParse({ ...asked, references: [{ ...named, description: "a".repeat(1501) }] }).success).toBe(false);
  });

  it("no picture is told the church", () => {
    for (const method of ["characterReference", "pagePicture", "coverArt"] as const) {
      const [input, asked] = inputs[method];
      expect(input.parse({ ...asked, church: "Catholic" })).not.toHaveProperty("church");
    }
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
