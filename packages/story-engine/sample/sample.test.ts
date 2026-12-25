import { createMemoryStore } from "@swistory/shared/storage";
import { ageBand } from "@swistory/shared/db/values";
import {
  AGE_BANDS,
  approvedBook,
  countWords,
  pageSchemaFor,
  storyDraftSchemaFor,
  type FileRef,
} from "../contract";
import { honestyDraft, longestPage, sampleBook, sampleDraft } from "./book";
import { getBookFiles, readSampleFile, withSampleFiles } from "./index";

const filesOf = () => {
  const files: FileRef[] = [];
  for (const page of sampleBook.pages) files.push(page.picture!, ...page.narrations.map((each) => each.audio));
  for (const character of sampleBook.characters) files.push(character.reference!);
  return [...files, sampleBook.cover.art!];
};

/** A PNG's own width and height, from its header. */
const pngSize = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
};

describe("the two stories", () => {
  it.each([
    ["the shepherd", sampleDraft],
    ["honesty", honestyDraft],
  ])("%s fits every age band at six pages", (_name, draft) => {
    for (const band of ageBand.options) {
      const schema = storyDraftSchemaFor({ kind: draft.kind, ageBand: band, pageCount: 6 });
      expect(schema.safeParse(draft).error, band).toBeUndefined();
    }
  });

  it("are one of each kind", () => {
    expect(sampleDraft).toMatchObject({ kind: "bible", scriptureRef: "Luke 15:3-7" });
    expect(honestyDraft).toMatchObject({ kind: "character", value: "honesty" });
  });
});

describe("the sample book", () => {
  it("is a whole approved book, for ages 3 to 5, as the design describes it", () => {
    expect(approvedBook.safeParse(sampleBook).error).toBeUndefined();
    expect(sampleBook).toMatchObject({
      title: "The Shepherd and the One Lost Sheep",
      ageBand: "3-5",
      pageCount: 6,
      styleId: "soft-watercolor",
      translation: "web",
    });
    expect(sampleBook.characters).toHaveLength(2);
    expect(sampleBook.questions).toHaveLength(3);
    expect(sampleBook.pages.map((page) => page.text)).toEqual(sampleDraft.pages.map((page) => page.text));
  });

  it("has a tap on every page, two of them with a spot", () => {
    expect(sampleBook.pages.filter((page) => page.tapTarget.spot)).toHaveLength(2);
  });

  // Holds for the real recording too: when the sound and narration.json are replaced, this says
  // whether they still fit the words.
  it("has a timing for every word, in order and inside the sound", () => {
    for (const page of sampleBook.pages) {
      expect(page.narrations).toHaveLength(1);
      const [narration] = page.narrations;
      expect(narration!.voiceId).toBe("sample");
      expect(narration!.words.map((word) => word.text), `page ${page.pageNumber}`).toEqual(page.text.split(/\s+/));
      expect(narration!.words.at(-1)!.endMs).toBeLessThanOrEqual(narration!.durationMs);
    }
  });

  it("has every file it names, and each picture is 4 by 3, its stated size, and small", async () => {
    const files = filesOf();
    expect(new Set(files.map((file) => file.key)).size).toBe(6 + 6 + 2 + 1);
    for (const file of files) {
      const { bytes, mimeType } = await readSampleFile(file.key);
      expect(mimeType, file.key).toBe(file.mimeType);
      if (file.mimeType !== "image/png") continue;
      expect(pngSize(bytes), file.key).toEqual({ width: file.width, height: file.height });
      expect(file.width! / file.height!).toBeCloseTo(4 / 3);
      expect(bytes.length, file.key).toBeLessThan(60_000);
    }
  });
});

describe("the longest page", () => {
  it("is exactly at the most for ages 9 to 12", () => {
    expect(countWords(longestPage.text)).toBe(AGE_BANDS["9-12"].maxWordsPerPage);
    expect(pageSchemaFor("9-12").safeParse(longestPage).error).toBeUndefined();
  });
});

describe("readSampleFile", () => {
  it("reads only the sample's own files", async () => {
    for (const key of ["sample/none.png", "sample/../book/shepherd.ts", "books/1/page.png", "sample/", "sample/toString"]) {
      await expect(readSampleFile(key), key).rejects.toThrow("not one of the sample book's files");
    }
  });
});

describe("withSampleFiles", () => {
  const urlForSample = (key: string) => `/files/${key}`;

  it("serves the sample's files and passes every other key on", async () => {
    const inner = createMemoryStore();
    const files = withSampleFiles(inner, { urlForSample });
    await files.put("books/1/a.png", new Uint8Array([1]), "image/png");

    expect((await files.get("sample/cover.png"))!.bytes).toEqual((await readSampleFile("sample/cover.png")).bytes);
    expect(await files.urlFor("sample/cover.png", { expiresInSeconds: 60 })).toBe("/files/sample/cover.png");
    expect(await inner.get("books/1/a.png")).not.toBeNull();
    expect(await files.urlFor("books/1/a.png", { expiresInSeconds: 60 })).toBe("memory:books/1/a.png");
    await files.remove("books/1/a.png");
    expect(await files.get("books/1/a.png")).toBeNull();
  });

  it("a sample file that is not there is null, as in any store", async () => {
    expect(await withSampleFiles(createMemoryStore(), { urlForSample }).get("sample/none.png")).toBeNull();
  });

  it("the sample cannot be written or removed", async () => {
    const files = withSampleFiles(createMemoryStore(), { urlForSample });
    await expect(files.put("sample/cover.png", new Uint8Array([1]), "image/png")).rejects.toThrow("cannot be changed");
    await expect(files.remove("sample/cover.png")).rejects.toThrow("cannot be changed");
  });

  it("getBookFiles is the app's store with the sample's files", async () => {
    const files = getBookFiles({ urlForSample });
    expect(await files.get("sample/page-1.mp3")).not.toBeNull();
  });
});
