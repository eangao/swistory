import { drawableLine, drawableText } from "./letters";

describe("drawableText", () => {
  it("joins a letter typed as two characters and leaves out what the fonts do not have", () => {
    expect(drawableText("Sen\u0303or \u{1F411}Pepe\u{1F468}\u200D\u{1F469}!")).toBe("Señor Pepe!");
    expect(drawableText("羊\u{1F411}")).toBe("");
    expect(drawableText("\uD83D")).toBe(""); // half an emoji
  });

  it("keeps typed line breaks, but no more than one blank line", () => {
    expect(drawableText("one\r\ntwo\rthree\u2028four")).toBe("one\ntwo\nthree\nfour");
    expect(drawableText("a\n\n\n\n\nb\n")).toBe("a\n\nb");
    expect(drawableText("a\n \u{1F411} \n\t\nb")).toBe("a\n\nb");
  });

  it("counts a line of only white space as blank, also a space that never breaks", () => {
    expect(drawableText("a\n\u00A0\n\u00A0\n\u00A0\nb")).toBe("a\n\nb");
    expect(drawableText("a\n \u00A0 \n\u2009\n \n\u00A0b")).toBe("a\n\n\u00A0b");
  });

  it("makes one space of many, of a tab, and of a space the fonts do not have", () => {
    expect(drawableText("a\t b   c \n d")).toBe("a b c\nd");
    expect(drawableText("a\u202Fb")).toBe("a b");
    expect(drawableText("a \u{1F411} b")).toBe("a b");
  });

  it("keeps a space that never breaks", () => {
    expect(drawableText("a\u00A0b")).toBe("a\u00A0b");
  });

  it("draws the hyphens the fonts do not have as a plain one, and drops invisible characters", () => {
    expect(drawableText("well\u2010known, well\u2011known")).toBe("well-known, well-known");
    expect(drawableText("she\u00ADpherd\u200B \u200Fsheep\uFEFF")).toBe("shepherd sheep");
  });
});

describe("drawableLine", () => {
  it("puts it all on one line", () => {
    expect(drawableLine(" The\nLost  Sheep ")).toBe("The Lost Sheep");
    expect(drawableLine("a\n\n\nb")).toBe("a b");
  });
});
