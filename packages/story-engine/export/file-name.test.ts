import { downloadName } from "./file-name";

const bytes = (text: string) => new TextEncoder().encode(text).length;

describe("downloadName", () => {
  it("is the title, then the part", () => {
    expect(downloadName("The Shepherd and the One Lost Sheep", null, "pdf")).toBe(
      "The Shepherd and the One Lost Sheep.pdf",
    );
    expect(downloadName("The Shepherd and the One Lost Sheep", "cover without title", "png")).toBe(
      "The Shepherd and the One Lost Sheep - cover without title.png",
    );
  });

  it("takes out what a computer or a phone refuses", () => {
    expect(downloadName('Who? "Me" / <You>: a\\b|c*', null, "pdf")).toBe("Who Me You abc.pdf");
    expect(downloadName("The\tLost\nSheep\u0000\u200B \uD83D", null, "pdf")).toBe("The Lost Sheep.pdf");
    expect(downloadName(" ..Noah.. ", null, "pdf")).toBe("Noah.pdf");
  });

  it("keeps letters our fonts do not have", () => {
    expect(downloadName("失われた羊", null, "pdf")).toBe("失われた羊.pdf");
  });

  it("is Story book when nothing is left, or the name is one Windows keeps for itself", () => {
    expect(downloadName("???", "page 1", "png")).toBe("Story book - page 1.png");
    for (const kept of ["CON", "aux", "Nul", "prn", "com1", "COM9", "lpt1", "LPT9", "con.old"]) {
      expect(downloadName(kept, null, "pdf")).toBe("Story book.pdf");
    }
    expect(downloadName("Connie", null, "pdf")).toBe("Connie.pdf");
  });

  it("cuts a long title at the end of a word, to 80 characters", () => {
    const title = "sheep ".repeat(20).trim(); // 119 characters
    expect(downloadName(title, null, "pdf")).toBe(`${"sheep ".repeat(13).trim()}.pdf`);
    expect(downloadName("a".repeat(80) + " b", null, "pdf")).toBe(`${"a".repeat(80)}.pdf`);
    expect(downloadName("a".repeat(120), null, "pdf")).toBe(`${"a".repeat(80)}.pdf`);
  });

  it("cuts to 150 bytes, never inside a character", () => {
    const name = downloadName("\u{1F411}".repeat(120), null, "pdf");
    expect(bytes(name.slice(0, -".pdf".length))).toBeLessThanOrEqual(150);
    expect(() => encodeURIComponent(name)).not.toThrow();
    expect(name).toBe(`${"\u{1F411}".repeat(37)}.pdf`);
  });
});
