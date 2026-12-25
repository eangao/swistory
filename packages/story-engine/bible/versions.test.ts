import { findOtherVersion, takeVersionOff } from "./versions";

describe("findOtherVersion", () => {
  it.each([
    ["Use the NIV for this", "NIV"],
    ["NIV.", "NIV"],
    ["(NIV)", "NIV"],
    ["the NKJV please", "NKJV"],
    ["the new king james version", "NKJV"],
    ["from the New\nKing  James Version", "NKJV"],
    ["Revised Standard Version", "RSV"],
    ["New Revised Standard Version", "NRSV"],
    ["new international reader's version", "NIrV"],
    ["New International Reader’s Version", "NIrV"],
  ])("finds the version in %j", (text, short) => {
    expect(findOtherVersion(text)).toBe(short);
  });

  it.each(["NIV", "NKJV", "ESV", "NLT", "NASB", "CSB", "NRSV", "RSV", "GNT", "NAB", "NABRE"])("finds %s", (short) => {
    expect(findOtherVersion(`a story from the ${short}, please`)).toBe(short);
  });

  it.each([
    "KJV",
    "WEB",
    "King James Version",
    "World English Bible",
    "niv",
    "NIVEA",
    "the message of the story",
    "the living Bible stories",
    "A NET full of fish",
    "AMP it up",
    "MSG",
    "",
  ])("answers null for %j", (text) => {
    expect(findOtherVersion(text)).toBeNull();
  });

  it("answers the first one named, and passes over our own", () => {
    expect(findOtherVersion("ESV or NIV")).toBe("ESV");
    expect(findOtherVersion("the New Living Translation or the ESV")).toBe("NLT");
    expect(findOtherVersion("KJV or NIV")).toBe("NIV");
  });
});

describe("takeVersionOff", () => {
  it.each([
    ["John 3:16 (NIV)", "NIV"],
    ["John 3:16(niv)", "NIV"],
    ["John 3:16 niv", "NIV"],
    ["John 3:16 NET", "NET"],
    ["John 3:16 (The Message)", "MSG"],
    ["John 3:16 New International Version", "NIV"],
    ["John 3:16 new king james version", "NKJV"],
    ["John 3:16 KJV", null],
    ["John 3:16 (WEB)", null],
    ["John 3:16 King James Version", null],
  ])("sets the version aside in %j", (reference, otherVersion) => {
    expect(takeVersionOff(reference)).toEqual({ rest: "John 3:16", otherVersion });
  });

  it.each(["John 3:16", "John 3:16 (XYZ)", "NIV", "the NIV of John 3:16", "John 3:16)"])("leaves %j alone", (reference) => {
    expect(takeVersionOff(reference)).toEqual({ rest: reference, otherVersion: null });
  });
});
