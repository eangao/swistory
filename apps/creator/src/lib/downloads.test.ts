import { downloadAddress } from "./downloads";

describe("where a download is asked for", () => {
  it("names the part, and for a page its number", () => {
    expect(downloadAddress("b1", { part: "book" })).toBe("/books/b1/download?part=book");
    expect(downloadAddress("b1", { part: "cover" })).toBe("/books/b1/download?part=cover");
    expect(downloadAddress("b1", { part: "cover-art" })).toBe("/books/b1/download?part=cover-art");
    expect(downloadAddress("b1", { part: "page", page: 3 })).toBe("/books/b1/download?part=page&page=3");
  });
});
