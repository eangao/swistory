import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { FileStore } from "@swistory/shared/storage";
import { lookUpClosingVerse } from "../bible";
import type { AgeBand, ApprovedBook, FileRef, Page, Translation } from "../contract";
import { longestPage, sampleBook } from "../sample/book";
import { coverPictureOf, makeBookPdf } from "./book-pdf";
import { DownloadError } from "./errors";
import { bookOfPages, bookWith, characterBook, sampleFiles } from "./testing/books";
import { inkBox, openedPdf, readPdf, wordsOf, type PdfPage } from "./testing/read-pdf";

// Reading back and drawing whole books, with room for a slow machine.
vi.setConfig({ testTimeout: 60_000 });

const MARGIN = 12;
const RIGHT = 210 - MARGIN;
const BOTTOM = 297 - MARGIN;
const PICTURE_BOTTOM = MARGIN + 139.5;

const even = (text: string) => text.replace(/\s+/g, " ").trim();
/** With no white space at all: a word broken over two lines reads as it was typed. */
const letters = (text: string) => text.replace(/\s+/g, "");

const read = async (book: ApprovedBook, files: FileStore = sampleFiles()) =>
  readPdf((await makeBookPdf(book, files)).bytes);

/** The sample with other words on its first page. */
const withWords = (text: string, ageBand: AgeBand = "3-5") =>
  bookWith({ ageBand, pages: sampleBook.pages.map((page, index) => (index === 0 ? { ...page, text } : page)) });

/** The sample with another file behind one page's picture. */
const withPicture = (pageNumber: number, picture: FileRef) =>
  bookWith({ pages: sampleBook.pages.map((page) => (page.pageNumber === pageNumber ? { ...page, picture } : page)) });

const png = (key: string): FileRef => ({ key, mimeType: "image/png", width: null, height: null });

const plainPicture = (width: number, height: number): Promise<Uint8Array> => {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "black";
  context.fillRect(0, 0, width, height);
  return canvas.encode("png");
};

/** The words of a story page, without its number. */
const storyLines = (page: PdfPage) => page.lines.slice(0, -1);

const thrownBy = async (promise: Promise<unknown>): Promise<DownloadError> => {
  const error = await promise.then(
    () => new Error("Nothing was thrown"),
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(DownloadError);
  return error as DownloadError;
};

describe("the pages", () => {
  it.each([6, 10, 14] as const)("a book of %i pages has two more, all A4, with its words in order", async (count) => {
    const book = bookOfPages(count);
    const { pages } = await read(book);
    expect(pages).toHaveLength(count + 2);
    for (const { width, height } of pages) {
      expect(width).toBeCloseTo(595.28, 2);
      expect(height).toBeCloseTo(841.89, 2);
    }
    expect(pages.slice(1, -1).map(wordsOf)).toEqual(book.pages.map((page) => `${even(page.text)} ${page.pageNumber}`));
  });

  it("only story pages have a number, in the middle at the bottom", async () => {
    const { pages } = await read(sampleBook);
    pages.slice(1, -1).forEach((page, index) => {
      const number = page.lines.at(-1)!;
      expect(number.text).toBe(String(index + 1));
      expect(number.size).toBeCloseTo(14);
      expect(number.bottom).toBeCloseTo(BOTTOM, 1);
      expect((number.left + number.right) / 2).toBeCloseTo(105, 1);
    });
    for (const page of [pages[0]!, pages.at(-1)!]) {
      expect(page.lines.filter((line) => /^\d+$/.test(line.text.trim()))).toEqual([]);
    }
  });

  it("every font is in the file, and is one of ours", async () => {
    const { bytes, mimeType, fileName } = await makeBookPdf(characterBook(), sampleFiles());
    expect({ mimeType, fileName }).toEqual({ mimeType: "application/pdf", fileName: "Hannah and the Blue Jar.pdf" });

    const file = openedPdf(bytes);
    const named = [...file.matchAll(/\/BaseFont \/(\S+)/g)].map((match) => match[1]!);
    expect(new Set(named.map((name) => name.replace(/^[A-Z]{6}\+/, "")))).toEqual(
      new Set(["Baloo2-Bold", "Nunito-Regular", "Nunito-Bold"]),
    );
    // One file for each font, so none is only named.
    expect(file.match(/\/FontFile2 /g)).toHaveLength(3);
    expect(file).not.toContain("Helvetica");

    const { pages } = await readPdf(bytes);
    const fontOf = (page: PdfPage, text: string) => page.lines.find((line) => line.text === text)?.font;
    expect(fontOf(pages.at(-1)!, "The End")).toContain("Baloo2-Bold");
    expect(fontOf(pages.at(-1)!, "Talk about it")).toContain("Baloo2-Bold");
    expect(pages[1]!.lines[0]!.font).toContain("Nunito-Regular");
  });
});

describe("the pictures", () => {
  it("are as wide as the margins allow when they are 4 by 3", async () => {
    const { pages } = await read(sampleBook);
    for (const page of pages.slice(0, -1)) {
      expect(page.pictures).toHaveLength(1);
      const [box] = page.pictures;
      expect(box!.left).toBeCloseTo(MARGIN, 1);
      expect(box!.right).toBeCloseTo(RIGHT, 1);
      expect(box!.bottom - box!.top).toBeCloseTo(139.5, 1);
    }
    expect(pages[1]!.pictures[0]!.top).toBeCloseTo(MARGIN, 1);
    expect(pages.at(-1)!.pictures).toEqual([]);
  });

  it.each([
    ["square", 300, 300, { left: 35.25, right: 174.75, top: 12, bottom: 151.5 }],
    ["3 by 1", 600, 200, { left: 12, right: 198, top: 50.75, bottom: 112.75 }],
  ])("keep their own shape in the same box: %s", async (_name, width, height, expected) => {
    const files = sampleFiles();
    await files.put("books/1/shape.png", await plainPicture(width, height), "image/png");
    const [box] = (await read(withPicture(1, png("books/1/shape.png")), files)).pages[1]!.pictures;
    for (const side of ["left", "right", "top", "bottom"] as const) expect(box![side]).toBeCloseTo(expected[side], 1);
  });
});

describe("the words of a page", () => {
  const ordinary = (count: number) => longestPage.text.split(" ").slice(0, count).join(" ");

  it.each([
    ["3-5", 25, 28],
    ["6-8", 50, 22],
    ["9-12", 90, 18],
  ] as const)("ages %s: %i ordinary words stay at the starting size", async (band, count, size) => {
    const text = ordinary(count);
    expect(text.split(" ")).toHaveLength(count);
    const { pages } = await read(withWords(text, band));
    expect(wordsOf(pages[1]!)).toBe(`${text} 1`);
    for (const line of storyLines(pages[1]!)) {
      expect(line.size).toBeCloseTo(size);
      expect(line.font).toContain("Nunito-Regular");
    }
  });

  it("are left aligned, 8 mm under the picture's box", async () => {
    const [first, ...rest] = storyLines((await read(sampleBook)).pages[1]!);
    for (const line of rest) expect(line.left).toBeCloseTo(first!.left, 1);
    // The line stands about one letter's height under its top.
    expect(first!.bottom).toBeGreaterThan(PICTURE_BOTTOM + 8);
    expect(first!.bottom).toBeLessThan(PICTURE_BOTTOM + 8 + 14);
  });

  it("stay inside the margin also when a line starts with a letter that leans out", async () => {
    const ink = await inkBox((await read(withWords("jump\n\u2044jump\n\u0301jump"))).pages[1]!);
    expect(ink.left).toBeGreaterThan(MARGIN - 0.25);
  });

  it("pasted with only spaces that never break, are laid out as if typed with plain ones", async () => {
    const { text } = sampleBook.pages[0]!;
    const typed = storyLines((await read(sampleBook)).pages[1]!);
    const pasted = storyLines((await read(withWords(text.replaceAll(" ", "\u00A0")))).pages[1]!);
    expect(pasted.map((line) => line.text)).toEqual(typed.map((line) => line.text));
    for (const line of pasted) expect(line.size).toBeCloseTo(28);
  });

  it("keep the breaks a grown-up typed", async () => {
    const lines = storyLines((await read(withWords("One.\r\n\r\n\r\n\tTwo.\nThree."))).pages[1]!);
    expect(lines.map((line) => line.text.trim())).toEqual(["One.", "Two.", "Three."]);
    const [one, two, three] = lines as [(typeof lines)[0], (typeof lines)[0], (typeof lines)[0]];
    expect(two.bottom - one.bottom).toBeCloseTo(2 * (three.bottom - two.bottom), 1);
  });
});

describe("the largest the contract allows", () => {
  // 90 words of 15 or 16 letters: 1411 letters and 89 spaces.
  const longWords = Array.from({ length: 90 }, (_, index) => "Wondrousmultitudes".slice(0, index < 61 ? 16 : 15)).join(" ");
  // Nothing in it repeats, so that no width is known from before.
  let seed = 7;
  const oneWord = Array.from({ length: 1500 }, () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return String.fromCharCode(97 + ((seed >> 16) % 26));
  }).join("");
  const alone = Array.from({ length: 90 }, (_, index) => "abcdefghij"[index % 10]).join("\n\n");
  const reference = `Luke 15:3-7${"; Song of Solomon 1:1-17".repeat(5)}`.slice(0, 120);
  const question = "Why did the shepherd leave the ninety-nine other sheep behind on the hills and go out all alone? "
    .repeat(4)
    .slice(0, 299)
    .trimEnd()
    .concat("?");
  // Three verses next to each other, the middle one the longest there is.
  const closing = "Esther 8:8-10";
  const texts = [longWords, oneWord, alone];

  const pages: Page[] = bookOfPages(14).pages.map((page, index) => ({ ...page, text: texts[index % 3]! }));
  const parts = {
    pageCount: 14,
    ageBand: "9-12",
    pages: pages as ApprovedBook["pages"],
    title: "W".repeat(120),
    questions: Array.from({ length: 5 }, () => question),
    closingVerseRef: closing,
  } as const satisfies Partial<ApprovedBook>;

  const books: [name: string, book: ApprovedBook, coverLine: string][] = [
    [
      "Bible",
      bookWith({ ...parts, questions: [...parts.questions], scriptureRef: reference }),
      `A Bible story · ${reference}`,
    ],
    [
      "character-building",
      characterBook({ ...parts, questions: [...parts.questions], value: "W".repeat(80) }),
      `A character-building story · ${"W".repeat(80)}`,
    ],
  ];

  it("is as large as it says", () => {
    expect(longWords).toHaveLength(1500);
    expect(oneWord).toHaveLength(1500);
    expect(reference).toHaveLength(120);
    expect(question.length).toBeGreaterThan(290);
  });

  it.each(books)("fits, every word of it: a %s story", async (_name, book, coverLine) => {
    const pdf = await read(book);
    expect(pdf.pages).toHaveLength(16);

    for (const page of pdf.pages) {
      const ink = await inkBox(page);
      expect(ink.left).toBeGreaterThan(MARGIN - 0.5);
      expect(ink.top).toBeGreaterThan(MARGIN - 0.5);
      expect(ink.right).toBeLessThan(RIGHT + 0.5);
      expect(ink.bottom).toBeLessThan(BOTTOM + 0.5);
    }

    const cover = pdf.pages[0]!;
    expect(letters(wordsOf(cover))).toBe(letters(coverLine));
    expect(cover.lines[0]!.bottom).toBeGreaterThan(cover.pictures[0]!.bottom + 8);

    book.pages.forEach((page, index) => {
      const drawn = pdf.pages[index + 1]!;
      expect(letters(wordsOf(drawn))).toBe(letters(page.text) + page.pageNumber);
      const lines = storyLines(drawn);
      // A letter is less than its size tall, and hangs less than a third of it under its line.
      const inMm = (points: number) => (points * 25.4) / 72;
      expect(lines[0]!.bottom - inMm(lines[0]!.size)).toBeGreaterThan(PICTURE_BOTTOM);
      const numberTop = drawn.lines.at(-1)!.bottom - inMm(14 * 0.72);
      expect(numberTop - (lines.at(-1)!.bottom + inMm(lines.at(-1)!.size * 0.3))).toBeGreaterThan(5.9);
    });

    const verse = await lookUpClosingVerse(closing, book.translation);
    if (!verse.found) throw new Error("The closing verse is not in the Bible");
    const end = letters(wordsOf(pdf.pages.at(-1)!));
    expect(end).toContain(letters(verse.text));
    expect(end).toContain(letters(`${closing} (WEB)`));
    expect(end.split(letters(question))).toHaveLength(6);
  });
});

describe("the cover", () => {
  const coverLine = async (book: ApprovedBook) => wordsOf((await read(book)).pages[0]!);

  it("says what kind of story it is, under the picture", async () => {
    const { pages } = await read(sampleBook);
    const [line] = pages[0]!.lines;
    const [picture] = pages[0]!.pictures;
    expect(pages[0]!.lines).toHaveLength(1);
    expect(line!.text).toBe("A Bible story · Luke 15:3-7");
    expect(line!.size).toBeCloseTo(20);
    expect(line!.font).toContain("Nunito-Bold");
    expect((line!.left + line!.right) / 2).toBeCloseTo(105, 1);
    expect(line!.bottom).toBeGreaterThan(picture!.bottom + 8);
    // The two together are in the middle: as much paper over the picture as under the line, about.
    expect(Math.abs(picture!.top - (297 - line!.bottom))).toBeLessThan(6);
  });

  it("has the reference there also when it is not on the picture", async () => {
    const book = bookWith({ cover: { ...sampleBook.cover, showReference: false } });
    expect(await coverLine(book)).toBe("A Bible story · Luke 15:3-7");
  });

  it("a character-building story names its value, and never says Bible story", async () => {
    const { bytes } = await makeBookPdf(characterBook(), sampleFiles());
    const pdf = await readPdf(bytes);
    expect(wordsOf(pdf.pages[0]!)).toBe("A character-building story · Honesty");
    expect(`${pdf.text} ${openedPdf(bytes)}`).not.toMatch(/bible story/i);
    expect(pdf.text).not.toMatch(/from the Bible/);
  });

  it("is drawn from the art: the stored titled cover is never read", async () => {
    const titled = bookWith({ cover: { ...sampleBook.cover, titled: png("books/1/not-there.png") } });
    const plain = await coverPictureOf(sampleBook, sampleFiles());
    expect(Buffer.from((await coverPictureOf(titled, sampleFiles())).bytes).equals(plain.bytes)).toBe(true);
    expect((await read(titled)).pages).toHaveLength(8);
  });

  it("has the title where the book says, and the reference only when it is shown on a Bible story", async () => {
    const coverOf = async (book: ApprovedBook) => Buffer.from((await coverPictureOf(book, sampleFiles())).bytes);
    const top = await coverOf(sampleBook);
    const bottom = await coverOf(bookWith({ cover: { ...sampleBook.cover, titlePosition: "bottom" } }));
    const unshown = await coverOf(bookWith({ cover: { ...sampleBook.cover, showReference: false } }));
    expect(top.equals(bottom)).toBe(false);
    expect(top.equals(unshown)).toBe(false);

    const { cover } = sampleBook;
    const shown = await coverOf(characterBook({ cover: { ...cover, showReference: true } }));
    expect(shown.equals(await coverOf(characterBook({ cover: { ...cover, showReference: false } })))).toBe(true);
  });
});

describe("the end", () => {
  const endOf = async (book: ApprovedBook) => (await read(book)).pages.at(-1)!;

  it("a Bible story says where it is from, then the questions", async () => {
    const end = await endOf(sampleBook);
    expect(wordsOf(end)).toBe(
      [
        "The End",
        "This story is from the Bible: Luke 15:3-7",
        "Talk about it",
        ...sampleBook.questions.map((question) => `• ${question}`),
      ].join(" "),
    );
    const sizeOf = (text: string) => end.lines.find((line) => line.text.includes(text))!.size;
    expect(sizeOf("The End")).toBeCloseTo(56);
    expect(sizeOf("from the Bible")).toBeCloseTo(20);
    expect(sizeOf("Talk about it")).toBeCloseTo(28);
    expect(sizeOf(sampleBook.questions[0]!)).toBeCloseTo(20);
    expect((end.lines[0]!.left + end.lines[0]!.right) / 2).toBeCloseTo(105, 1);
  });

  it("a question's second line starts under its first word", async () => {
    const question = "What would you say to a friend who told you the truth when it was very hard to tell it to you?";
    const { lines } = await endOf(bookWith({ questions: [question] }));
    const at = lines.findIndex((line) => line.text.startsWith("•"));
    expect(lines[at + 1]!.left).toBeGreaterThan(lines[at]!.left + 3);
  });

  it.each(["web", "kjv"] as const)("the closing verse is word for word the lookup's: %s", async (translation: Translation) => {
    const verse = await lookUpClosingVerse("Ephesians 4:25", translation);
    if (!verse.found) throw new Error("The closing verse is not in the Bible");
    // Only white space is evened out: a line of the page may break where the verse has a space.
    expect(wordsOf(await endOf(characterBook({ translation })))).toContain(
      `The End ${even(verse.text)} Ephesians 4:25 (${translation.toUpperCase()}) Talk about it`,
    );
  });

  it("a verse that is not found has its reference and no words", async () => {
    expect(wordsOf(await endOf(characterBook({ closingVerseRef: "Ephesians 40:1" })))).toContain(
      "The End Ephesians 40:1 (WEB) Talk about it",
    );
  });
});

describe("refused", () => {
  const refusal = (book: unknown, files = sampleFiles()) => thrownBy(makeBookPdf(book as ApprovedBook, files));

  it("a book in review, and one with a page not approved", async () => {
    const pages = sampleBook.pages.map((page, index) => (index === 2 ? { ...page, approved: false } : page));
    expect(await refusal({ ...sampleBook, state: "in_review" })).toMatchObject({ code: "not_approved", part: null });
    expect(await refusal({ ...sampleBook, pages })).toMatchObject({ code: "not_approved", part: null });
  });

  it("a missing file, naming the page and never the key", async () => {
    const error = await refusal(withPicture(3, png("books/1/secret-name.png")));
    expect(error).toMatchObject({ code: "missing_file", part: "page 3" });
    expect(error.message).not.toContain("secret-name");
  });

  it("a file that is not a picture", async () => {
    const files = sampleFiles();
    await files.put("books/1/words.png", new TextEncoder().encode("Not a picture."), "image/png");
    expect(await refusal(withPicture(2, png("books/1/words.png")), files)).toMatchObject({
      code: "unreadable_file",
      part: "page 2",
    });
  });
});

describe("letters the fonts do not have", () => {
  it("an emoji is left out, with no box in its place", async () => {
    const words = withWords("One 🐑 sheep.");
    const { bytes, fileName } = await makeBookPdf(
      { ...words, title: "The Sheep 🐑", questions: ["Who 🐑 is it?", "🐑"] },
      sampleFiles(),
    );
    expect(fileName).toBe("The Sheep 🐑.pdf");
    const { pages, info } = await readPdf(bytes);
    expect(wordsOf(pages[1]!)).toBe("One sheep. 1");
    // A question with nothing left has no bullet.
    expect(wordsOf(pages.at(-1)!)).toMatch(/Talk about it • Who is it\?$/);
    expect(info.Title).toBe("The Sheep 🐑");
  });

  it("nothing our fonts can draw anywhere still makes a book", async () => {
    const title = "迷失的羊";
    const pages = sampleBook.pages.map((page) => ({ ...page, text: title }));
    const { bytes, fileName } = await makeBookPdf(
      bookWith({ title, pages, scriptureRef: title, closingVerseRef: title, questions: [title] }),
      sampleFiles(),
    );
    expect(fileName).toBe(`${title}.pdf`);
    const pdf = await readPdf(bytes);
    expect(pdf.pages).toHaveLength(8);
    expect(pdf.text).toBe("A Bible story 1 2 3 4 5 6 The End This story is from the Bible");
  });
});

describe("the file", () => {
  it("says what it is, and no author", async () => {
    const { info, language } = await read(sampleBook);
    expect(info).toMatchObject({ Title: sampleBook.title, Creator: "swiStories", Producer: "swiStories" });
    expect(info).not.toHaveProperty("Author");
    expect(language).toBe("en");
  });

  it("draws every letter by itself, so any reader finds and speaks whole words", async () => {
    const words = "The little waffle fell off the fifth floor. Find it!";
    const { bytes } = await makeBookPdf({ ...withWords(words), questions: [words] }, sampleFiles());
    // One drawn sign that stands for two letters, such as a joined "fl".
    expect(openedPdf(bytes)).not.toMatch(/<[0-9a-f]{4}(?: [0-9a-f]{4})+>/);
    expect(wordsOf((await readPdf(bytes)).pages[1]!)).toBe(`${words} 1`);
  });

  it("holds nothing private", async () => {
    const book = bookWith({ idea: "A secret idea", storyPlan: "A secret plan" });
    const { bytes } = await makeBookPdf(book, sampleFiles());
    const file = openedPdf(bytes);
    // The streams really are open: this is how PDFKit starts a page's words.
    expect(file).toContain("\nBT\n");

    const { text, info } = await readPdf(bytes);
    const everything = `${file} ${file.replaceAll("\0", "")} ${text} ${JSON.stringify(info)}`;
    const keys = [book.cover.art, ...book.pages.map((page) => page.picture)].map((picture) => picture.key);
    const secrets = [book.id, book.ownerId, ...book.pages.map((page) => page.id), ...keys, book.idea, book.storyPlan];
    expect(secrets.filter((secret) => everything.includes(secret))).toEqual([]);
    expect(everything).not.toContain("sample/");
  });

  it("a long book of large, detailed pictures stays under 25 MB", async () => {
    const files = sampleFiles();
    const noisy = await noisyPicture(2048, 1536);
    expect(noisy.length).toBeGreaterThan(5_000_000);
    await files.put("books/1/noisy.png", noisy, "image/png");
    const picture = png("books/1/noisy.png");
    const book = bookOfPages(14);
    const { bytes } = await makeBookPdf(
      { ...book, cover: { ...book.cover, art: picture }, pages: book.pages.map((page) => ({ ...page, picture })) },
      files,
    );
    expect(bytes.length).toBeLessThan(25_000_000);
    expect(bytes.length).toBeGreaterThan(5_000_000);
  }, 120_000);
});

/** Soft shapes with a grain on every dot, always the same: more detail than a painted picture has. */
async function noisyPicture(width: number, height: number): Promise<Uint8Array> {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  const picture = context.createImageData(width, height);
  let seed = 7;
  for (let at = 0; at < picture.data.length; at += 4) {
    const x = (at / 4) % width;
    const y = Math.floor(at / 4 / width);
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    const grain = (seed >> 16) % 48;
    picture.data[at] = 100 + 60 * Math.sin(x / 19) + grain;
    picture.data[at + 1] = 100 + 60 * Math.sin(y / 23) + grain;
    picture.data[at + 2] = 100 + 60 * Math.sin((x + y) / 31) + grain;
    picture.data[at + 3] = 255;
  }
  context.putImageData(picture, 0, 0);
  const bytes = await canvas.encode("png");
  expect((await loadImage(bytes)).width).toBe(width);
  return bytes;
}
