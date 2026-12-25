import { isPublicPath } from "./public-paths";

describe("isPublicPath", () => {
  it.each([
    "/",
    "/terms",
    "/privacy",
    "/sample",
    "/sample-files/pages/1.svg",
    "/sign-in",
    "/auth/callback",
    "/auth/ended",
  ])("opens %s to anyone", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it.each([
    "/books",
    "/books/abc/read",
    "/create",
    "/settings",
    "/consent",
    "/samples",
    "/sample/x",
    "/sample-files",
    "/sample-files-2/x",
    "/termsx",
    "/terms/x",
    "/auth",
    "/auth/other",
    "/sign-in-help",
    "/not-listed",
  ])("guards %s", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });
});
