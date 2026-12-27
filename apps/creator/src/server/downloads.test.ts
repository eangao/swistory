import { attachment, piecesOf } from "./downloads";

describe("the name a download is saved under", () => {
  it("is given plainly in ASCII, and whole in UTF-8", () => {
    expect(attachment("The Lost Sheep - page 3.png")).toBe(
      "attachment; filename=\"The Lost Sheep - page 3.png\"; filename*=UTF-8''The%20Lost%20Sheep%20-%20page%203.png",
    );
  });

  it("keeps an accented letter's shape in the plain name, and escapes what a header may not hold", () => {
    expect(attachment("Noé's (ark) 船*.pdf")).toBe(
      "attachment; filename=\"Noe's (ark) _*.pdf\"; filename*=UTF-8''No%C3%A9%27s%20%28ark%29%20%E8%88%B9%2A.pdf",
    );
    expect(attachment('a"b\\c\r\n.pdf')).toContain('filename="a_b_c__.pdf"');
  });
});

describe("the pieces of a file", () => {
  const bytes = Uint8Array.from({ length: 150_000 }, (_, index) => index % 251);

  it("are 64 KB each, and whole together", async () => {
    const sizes: number[] = [];
    const read: number[] = [];
    for await (const piece of piecesOf(bytes)) {
      sizes.push(piece.length);
      read.push(...piece);
    }
    expect(sizes).toEqual([65_536, 65_536, 18_928]);
    expect(Uint8Array.from(read)).toEqual(bytes);
  });

  it("stop when the request is cancelled", async () => {
    const reader = piecesOf(bytes).getReader();
    await reader.read();

    await expect(reader.cancel()).resolves.toBeUndefined();
    expect((await reader.read()).done).toBe(true);
  });
});
