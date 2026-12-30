import { accountSettingsSchema, CHURCH_MAX } from "./account-settings";

describe("account settings", () => {
  it("an empty column reads as every default, so a new setting needs no migration", () => {
    expect(accountSettingsSchema.parse({})).toEqual({
      voiceId: "sample",
      translation: "web",
      jesusDepiction: null,
      movement: true,
      tapSounds: true,
      autoPageTurn: false,
      church: null,
    });
  });

  it("keeps what was chosen and fills the rest", () => {
    expect(accountSettingsSchema.parse({ translation: "kjv", movement: false })).toMatchObject({
      translation: "kjv",
      movement: false,
      tapSounds: true,
    });
  });

  it.each(["face", "no-face", "not-drawn"])("keeps how Jesus is shown: %s", (jesusDepiction) => {
    expect(accountSettingsSchema.parse({ jesusDepiction }).jesusDepiction).toBe(jesusDepiction);
  });

  it.each([null, undefined, "old", "", 7])("reads %j as no choice made, and keeps the other fields", (jesusDepiction) => {
    expect(accountSettingsSchema.parse({ jesusDepiction, translation: "kjv", church: "Catholic" })).toMatchObject({
      jesusDepiction: null,
      translation: "kjv",
      church: "Catholic",
    });
  });

  it("refuses a translation the lookup does not have", () => {
    expect(accountSettingsSchema.safeParse({ translation: "niv" }).success).toBe(false);
  });

  it("keeps a church as it was typed, without the spaces around it", () => {
    expect(accountSettingsSchema.parse({ church: " Catholic " }).church).toBe("Catholic");
    expect(accountSettingsSchema.parse({ church: "a".repeat(CHURCH_MAX) }).church).toHaveLength(80);
    expect(accountSettingsSchema.parse({ church: null }).church).toBeNull();
  });

  it.each([
    ["only spaces", "   "],
    ["81 characters", "a".repeat(81)],
  ])("refuses a church of %s", (_, church) => {
    expect(accountSettingsSchema.safeParse({ church }).success).toBe(false);
  });
});
