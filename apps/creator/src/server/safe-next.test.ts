import { HOME, safeNext, withNext } from "./safe-next";

describe("safeNext", () => {
  it.each([
    ["nothing", undefined],
    ["null", null],
    ["an empty string", ""],
    ["no leading slash", "books"],
    ["a leading space", " /books"],
    ["another site", "https://evil.com"],
    ["a script", "javascript:alert(1)"],
    ["two slashes", "//evil.com"],
    ["a backslash", "/\\evil.com"],
    ["a backslash further in", "/books\\..\\evil.com"],
    ["a tab between two slashes", "/\t/evil.com"],
    ["a line break between two slashes", "/\n/evil.com"],
    ["a dot segment that leaves two slashes", "/.//evil.com"],
    ["an encoded dot segment that leaves two slashes", "/%2e//evil.com"],
    ["a climb that leaves two slashes", "/a/..//evil.com"],
    ["an address that does not parse", "/\t/["],
    ["sign in", "/sign-in"],
    ["sign in with a slash", "/sign-in/"],
    ["sign in with a query", "/sign-in?next=/books"],
    ["sign in with a hash", "/sign-in#x"],
    ["sign in behind a dot segment", "/books/../sign-in"],
    ["a string that is too long", `/${"a".repeat(2048)}`],
    ["an array", ["/settings"]],
  ])("refuses %s", (_, raw) => {
    expect(safeNext(raw)).toBe("/books");
  });

  it.each(["/books?show=bible", "/create?book=1&x=%2F", "/", "/sign-in-help", "/settings#sound", "/books?to=//evil.com"])(
    "keeps %s",
    (raw) => {
      expect(safeNext(raw)).toBe(raw);
    },
  );

  it("returns the path as it parsed, not as it was written", () => {
    expect(safeNext("/create/../settings")).toBe("/settings");
  });

  it("goes home to My books", () => {
    expect(HOME).toBe("/books");
  });
});

describe("withNext", () => {
  it("carries the path as one query value", () => {
    expect(withNext("/sign-in", "/books/abc?x=1&y=2")).toBe("/sign-in?next=%2Fbooks%2Fabc%3Fx%3D1%26y%3D2");
  });

  it("carries only a safe path", () => {
    expect(withNext("/consent", "//evil.com")).toBe("/consent?next=%2Fbooks");
  });
});
