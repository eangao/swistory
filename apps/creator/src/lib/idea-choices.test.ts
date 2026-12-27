import { CHIP_GROUPS, GROUPS_FOR } from "./idea-choices";

describe("the chips", () => {
  it("offers four fixed lists, each with its label", () => {
    expect(CHIP_GROUPS).toEqual({
      value: {
        label: "Teach a value",
        choices: ["Kindness", "Honesty", "Forgiveness", "Courage", "Sharing", "Thankfulness", "Patience", "Obedience"],
      },
      bibleCharacter: {
        label: "A Bible character",
        choices: ["Jesus", "David", "Esther", "Daniel", "Ruth", "Noah", "Moses", "Joseph", "Jonah", "Mary"],
      },
      mainCharacter: { label: "Main character", choices: ["An animal", "A child", "Two friends", "A family"] },
      place: { label: "Place", choices: ["A farm", "A village", "A school", "By the sea"] },
    });
  });

  it("shows each kind of story its own groups, in order", () => {
    expect(GROUPS_FOR).toEqual({
      bible: ["bibleCharacter", "value"],
      character: ["value", "mainCharacter", "place"],
    });
  });
});
