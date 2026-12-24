import { accountSettingsSchema } from "./account-settings";

describe("account settings", () => {
  it("an empty column reads as every default, so a new setting needs no migration", () => {
    expect(accountSettingsSchema.parse({})).toEqual({
      voiceId: "sample",
      translation: "web",
      jesusDepiction: null,
      movement: true,
      tapSounds: true,
      autoPageTurn: false,
    });
  });

  it("keeps what was chosen and fills the rest", () => {
    expect(accountSettingsSchema.parse({ translation: "kjv", movement: false })).toMatchObject({
      translation: "kjv",
      movement: false,
      tapSounds: true,
    });
  });

  it("refuses a translation the lookup does not have", () => {
    expect(accountSettingsSchema.safeParse({ translation: "niv" }).success).toBe(false);
  });
});
