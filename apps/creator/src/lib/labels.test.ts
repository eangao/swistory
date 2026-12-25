import { ageLabel, KIND_LABELS } from "./labels";

describe("the labels", () => {
  it("names each kind of story", () => {
    expect(KIND_LABELS).toEqual({ bible: "Bible story", character: "Character-building" });
  });

  it.each([
    ["3-5", "Ages 3 to 5"],
    ["6-8", "Ages 6 to 8"],
    ["9-12", "Ages 9 to 12"],
  ] as const)("says who %s is for", (band, label) => {
    expect(ageLabel(band)).toBe(label);
  });
});
