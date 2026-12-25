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
    ["New American Standard Version", "NASB"],
    ["the New American Standard Bible", "NASB"],
    ["the New King James Bible", "NKJV"],
    ["New King James Bible", "NKJV"],
    ["Use NASB1995", "NASB"],
    ["NASB95", "NASB"],
    ["NIV84", "NIV"],
    ["NIVUK", "NIV"],
    ["ESVUK", "ESV"],
    ["RSVCE", "RSV"],
    ["NRSVCE", "NRSV"],
    ["Legacy Standard Bible", "LSB"],
    ["the Jerusalem Bible says", "JB"],
    ["the Douay-Rheims", "DRA"],
    ["Easy\u2011to\u2011Read Version", "ERV"],
    ["God's Word Translation", "GW"],
    ["21st Century King James Version", "KJ21"],
    ["The Passion Translation", "TPT"],
  ])("finds the version in %j", (text, short) => {
    expect(findOtherVersion(text)).toBe(short);
  });

  it.each(["NIV", "NKJV", "ESV", "NLT", "NASB", "CSB", "NRSV", "RSV", "GNT", "NAB", "NABRE", "TNIV", "CEB", "LSB", "BSB", "YLT", "DRA", "REB", "NEB", "ERV", "KJ21", "TPT", "MEV"])("finds %s", (short) => {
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
    "GW",
    "My son JB finds a lost sheep",
    "a new American standard of living",
    "when new King James is crowned",
    "King James",
    "they speak common English Bible words",
    "a new English Bible for my child",
    "a new English translation of it",
    "a modern English version of the story",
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
    ["John 3:16 King James", null],
    ["John 3:16 New King James", "NKJV"],
    ["John 3:16 New King James Bible", "NKJV"],
    ["John 3:16 New American Standard", "NASB"],
    ["John 3:16 New American Standard Version", "NASB"],
    ["John 3:16 NASB95", "NASB"],
    ["John 3:16 niv84", "NIV"],
    ["John 3:16 GW", "GW"],
    ["John 3:16 Common English Bible", "CEB"],
    ["John 3:16 New English Bible", "NEB"],
    ["John 3:16 Modern English Version", "MEV"],
    ["John 3:16 21st Century King James Version", "KJ21"],
    ["John 3:16 Jerusalem Bible", "JB"],
    ["John 3:16 JB", "JB"],
    ["John 3:16.", null],
    ["John 3:16 NIV.", "NIV"],
    ["John 3:16 (NIV).", "NIV"],
    ["John 3:16, NIV", "NIV"],
    ["John 3:16 [NIV]", "NIV"],
    ["John 3:16, [NIV]", "NIV"],
    ["John 3:16, King James Version", null],
    ["John 3:16 King James Version", null],
  ])("sets the version aside in %j", (reference, otherVersion) => {
    expect(takeVersionOff(reference)).toEqual({ rest: "John 3:16", otherVersion });
  });

  it.each(["Ruth; Jb", "Ruth; NIV", "Ruth; (NIV)", "Ruth; [JB]"])("takes no version off right after a separator: %j", (reference) => {
    expect(takeVersionOff(reference)).toEqual({ rest: reference, otherVersion: null });
  });

  it("drops one closing full stop only", () => {
    expect(takeVersionOff("John 3:16..")).toEqual({ rest: "John 3:16.", otherVersion: null });
  });

  it.each([
    "John 3:16,",
    "John 3:16 Newer King James Version",
    "John 3:16 Revised King James Version",
    "John 3:16 New World English Bible",
    "John 3:16 New KJV",
    "John 3:16 [XYZ]",
    "John 3:16 (NIV]",
    "John 3:16",
    "John 3:16 (XYZ)",
    "NIV",
    "the NIV of John 3:16",
    "John 3:16)",
  ])("leaves %j alone", (reference) => {
    expect(takeVersionOff(reference)).toEqual({ rest: reference, otherVersion: null });
  });
});
