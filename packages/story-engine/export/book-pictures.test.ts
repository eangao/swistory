import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { FileStore } from "@swistory/shared/storage";
import * as door from "@swistory/story-engine/export";
import type { ApprovedBook, FileRef } from "../contract";
import { sampleBook } from "../sample/book";
import { makeCoverPicture, makePagePicture } from "./book-pictures";
import { drawCoverTitle } from "./cover-title";
import { DownloadError } from "./errors";
import { bookWith, characterBook, sampleFiles } from "./testing/books";

// Drawing and packing whole pictures, with room for a slow machine.
vi.setConfig({ testTimeout: 30_000 });

const TITLE = "The Shepherd and the One Lost Sheep";

const stored = async (file: FileRef, files: FileStore = sampleFiles()) => (await files.get(file.key))!.bytes;

const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));

/** The sample with another file behind its first page's picture. */
const withFirstPicture = (picture: FileRef) =>
  bookWith({ pages: sampleBook.pages.map((page, index) => (index === 0 ? { ...page, picture } : page)) });

const thrownBy = async (promise: Promise<unknown>): Promise<DownloadError> => {
  const error = await promise.then(
    () => new Error("Nothing was thrown"),
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(DownloadError);
  return error as DownloadError;
};

describe("the cover by itself", () => {
  it("without its title is the art, byte for byte", async () => {
    const download = await makeCoverPicture(sampleBook, sampleFiles(), { withTitle: false });
    expect(download.mimeType).toBe("image/png");
    expect(download.fileName).toBe(`${TITLE} - cover without title.png`);
    expect(same(download.bytes, await stored(sampleBook.cover.art))).toBe(true);
  });

  it.each(["top", "bottom"] as const)("has the title and the reference drawn at the %s", async (titlePosition) => {
    const book = bookWith({ cover: { ...sampleBook.cover, titlePosition } });
    const download = await makeCoverPicture(book, sampleFiles(), { withTitle: true });
    const expected = await drawCoverTitle({
      art: await stored(book.cover.art),
      title: TITLE,
      reference: book.scriptureRef,
      position: titlePosition,
    });
    expect(download.mimeType).toBe("image/png");
    expect(download.fileName).toBe(`${TITLE} - cover.png`);
    expect(same(download.bytes, expected.bytes)).toBe(true);
  });

  it.each([
    ["the reference switched off", bookWith({ cover: { ...sampleBook.cover, showReference: false } })],
    ["a character-building story", characterBook()],
  ])("has no reference with %s", async (_name, book: ApprovedBook) => {
    const download = await makeCoverPicture(book, sampleFiles(), { withTitle: true });
    const art = await stored(book.cover.art);
    const drawn = { art, title: book.title, position: book.cover.titlePosition };
    expect(same(download.bytes, (await drawCoverTitle({ ...drawn, reference: null })).bytes)).toBe(true);
    // The check can tell: with a reference the picture is another one.
    expect(same(download.bytes, (await drawCoverTitle({ ...drawn, reference: "Luke 15:3-7" })).bytes)).toBe(false);
  });
});

describe("a page's picture by itself", () => {
  it("is the stored PNG, byte for byte", async () => {
    const download = await makePagePicture(sampleBook, sampleFiles(), 1);
    expect(download.mimeType).toBe("image/png");
    expect(download.fileName).toBe(`${TITLE} - page 1.png`);
    expect(same(download.bytes, await stored(sampleBook.pages[0]!.picture))).toBe(true);
  });

  it("turns a stored JPEG into a PNG of the same size", async () => {
    const files = sampleFiles();
    const canvas = createCanvas(320, 200);
    canvas.getContext("2d").fillRect(0, 0, 160, 200);
    await files.put("books/1/page.jpg", await canvas.encode("jpeg", 90), "image/jpeg");
    const picture: FileRef = { key: "books/1/page.jpg", mimeType: "image/jpeg", width: null, height: null };

    const { bytes } = await makePagePicture(withFirstPicture(picture), files, 1);
    expect(Buffer.from(bytes.subarray(0, 8)).toString("latin1")).toBe("\x89PNG\r\n\x1a\n");
    const image = await loadImage(Buffer.from(bytes));
    expect([image.width, image.height]).toEqual([320, 200]);
  });

  it.each([0, 7, 1.5, Number.NaN])("is refused for page %s, which is not there", async (pageNumber) => {
    const error = await thrownBy(makePagePicture(sampleBook, sampleFiles(), pageNumber));
    expect(error.code).toBe("no_such_page");
    expect(error.message).toBe(`There is no page ${pageNumber}`);
  });
});

type Make = (book: ApprovedBook, files: FileStore) => Promise<unknown>;

const both: [string, Make][] = [
  ["the cover without its title", (book, files) => makeCoverPicture(book, files, { withTitle: false })],
  ["the cover with its title", (book, files) => makeCoverPicture(book, files, { withTitle: true })],
  ["a page's picture", (book, files) => makePagePicture(book, files, 1)],
];

const oneUnapproved = sampleBook.pages.map((page) => ({ ...page, approved: page.pageNumber !== 3 }));

describe.each(both)("%s is refused", (_name, make) => {
  it.each([
    ["in review", { ...sampleBook, state: "in_review" }],
    ["with a page nobody approved", { ...sampleBook, pages: oneUnapproved }],
  ])("for a book %s", async (_why, book) => {
    const error = await thrownBy(make(book as ApprovedBook, sampleFiles()));
    expect(error.code).toBe("not_approved");
  });

  it("when its file is missing", async () => {
    const gone: FileRef = { key: "books/1/gone.png", mimeType: "image/png", width: null, height: null };
    const book = bookWith({
      cover: { ...sampleBook.cover, art: gone },
      pages: sampleBook.pages.map((page) => ({ ...page, picture: gone })),
    });
    const error = await thrownBy(make(book, sampleFiles()));
    expect(error.code).toBe("missing_file");
    expect(error.message).not.toContain("books/");
  });
});

it("the package's door has the four functions and the error, and nothing else", () => {
  expect(Object.keys(door).sort()).toEqual([
    "DownloadError",
    "drawCoverTitle",
    "makeBookPdf",
    "makeCoverPicture",
    "makePagePicture",
  ]);
});
