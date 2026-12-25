import { bookFiles, sampleFileUrl } from "./book-files";

describe("the app's file store", () => {
  it("serves a sample file from the app", async () => {
    expect(sampleFileUrl("sample/cover.png")).toBe("/sample-files/cover.png");
    expect(await bookFiles().urlFor("sample/page-1.mp3", { expiresInSeconds: 60 })).toBe("/sample-files/page-1.mp3");
  });
});
