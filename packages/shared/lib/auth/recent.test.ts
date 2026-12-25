import { signedInRecently } from "./recent";

const now = 1_800_000_000;
const at = (...timestamps: number[]) => ({ amr: timestamps.map((timestamp) => ({ method: "otp", timestamp })) });

describe("signedInRecently", () => {
  it("is true at exactly 15 minutes, and false a second later", () => {
    expect(signedInRecently(at(now - 900), now)).toBe(true);
    expect(signedInRecently(at(now - 901), now)).toBe(false);
  });

  it("goes by the newest sign in, in any order", () => {
    expect(signedInRecently(at(now - 5000, now - 10, now - 9000), now)).toBe(true);
  });

  it("allows a clock up to a minute ahead, and no further", () => {
    expect(signedInRecently(at(now + 60), now)).toBe(true);
    expect(signedInRecently(at(now + 61), now)).toBe(false);
  });

  it.each([
    ["missing", undefined],
    ["empty", []],
    ["a list of names", ["otp", "oauth"]],
    ["not a list", "otp"],
    ["without timestamps", [{ method: "otp" }, null]],
  ])("is false when the list is %s", (_case, amr) => {
    expect(signedInRecently({ amr }, now)).toBe(false);
  });
});
