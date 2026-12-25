import * as values from "./values";

describe("the fixed values", () => {
  // Written out here a second time on purpose: later items store and compare these exact words.
  it.each([
    ["storyKind", ["bible", "character"]],
    ["bookState", ["draft", "making", "failed", "in_review", "approved"]],
    ["pictureState", ["waiting", "making", "ready", "failed", "blocked"]],
    ["visibility", ["only_me", "private_link", "public"]],
    ["ageBand", ["3-5", "6-8", "9-12"]],
    [
      "pictureStyle",
      [
        "soft-watercolor",
        "classic-storybook",
        "bright-cartoon",
        "paper-cutout",
        "crayon-drawing",
        "clay-3d",
        "flat-pastel",
        "pencil-sketch",
      ],
    ],
    ["translation", ["web", "kjv"]],
    ["language", ["en"]],
    ["titlePosition", ["top", "bottom"]],
    [
      "capability",
      ["story_plan", "story", "rewrite", "faithfulness", "picture", "picture_check", "voice", "screen"],
    ],
    ["jobKind", ["book", "page_picture", "page_words", "characters", "cover", "narration"]],
    ["jobState", ["queued", "running", "done", "failed", "cancelled"]],
    ["stageKind", ["story", "characters", "pictures", "cover", "voice"]],
    ["stageStatus", ["pending", "running", "done", "failed", "skipped"]],
    ["providerCallStatus", ["running", "done", "failed"]],
    ["creditKind", ["picture", "video"]],
    ["ledgerKind", ["purchase", "debit", "refund", "free", "adjustment"]],
    ["priceKind", ["pack", "cost", "allowance", "cap"]],
    ["orderStatus", ["pending", "paid", "failed", "expired", "refunded"]],
    ["consentDocument", ["terms", "privacy"]],
  ] as const)("%s", (name, expected) => {
    expect(values[name].options).toEqual(expected);
  });

  it("a book has 6, 10, or 14 pages", () => {
    expect(values.PAGE_COUNTS).toEqual([6, 10, 14]);
    expect(values.pageCount.safeParse(10).success).toBe(true);
    expect(values.pageCount.safeParse(7).success).toBe(false);
  });

  it("every picture style has a name to show", () => {
    expect(values.PICTURE_STYLES.map((style) => style.id)).toEqual(values.pictureStyle.options);
    expect(values.PICTURE_STYLES.map((style) => style.name)).toEqual([
      "Soft watercolor",
      "Classic storybook",
      "Bright cartoon",
      "Paper cut-out",
      "Crayon drawing",
      "Clay 3D",
      "Flat pastel",
      "Pencil sketch",
    ]);
  });
});
