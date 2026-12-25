import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BOOKS } from "./books";

const noted: string[] = [];
const files = ["web", "kjv"].flatMap((translation) => BOOKS.map((book) => `${translation}/${book.id}`));

beforeEach(() => {
  vi.resetModules();
  noted.length = 0;
  for (const file of files) {
    vi.doMock(`./text/${file}.json`, async () => {
      noted.push(file);
      return vi.importActual(`./text/${file}.json`);
    });
  }
});

describe("what gets loaded", () => {
  it("is nothing for importing the module or reading a reference", async () => {
    const bible = await import("./index");
    bible.parseReference("Luke 15:3-7");
    bible.findOtherVersion("A story from the NIV");
    expect(files).toHaveLength(132);
    expect(noted).toEqual([]);
  });

  it.each(["the lost sheep", "Luke 30", "Tobit 4:15", "Acts 8:37", "Genesis; Luke 30"])(
    "is nothing for %s, which is refused",
    async (reference) => {
      const { lookUpPassage } = await import("./index");
      expect((await lookUpPassage(reference, "web")).found).toBe(false);
      expect(noted).toEqual([]);
    },
  );

  it("is nothing for a list too long for a closing verse", async () => {
    const { lookUpClosingVerse } = await import("./index");
    expect((await lookUpClosingVerse("Genesis", "web")).found).toBe(false);
    expect(noted).toEqual([]);
  });

  it("is nothing for fifty whole books: their names are already too long", async () => {
    const { lookUpPassage } = await import("./index");
    const fifty = BOOKS.slice(0, 50)
      .map((book) => book.name)
      .join("; ");
    expect(await lookUpPassage(fifty, "web")).toMatchObject({ found: false, reason: "too_long" });
    expect(noted).toEqual([]);
  });

  it("is only Luke for Luke", async () => {
    const { lookUpPassage } = await import("./index");
    expect((await lookUpPassage("Luke 15:3-7", "web")).found).toBe(true);
    expect(noted).toEqual(["web/LUK"]);
  });

  it("stops as soon as the words are too long", async () => {
    const { lookUpPassage } = await import("./index");
    const answer = await lookUpPassage("Ruth; Genesis; Exodus; Leviticus; Numbers; Deuteronomy", "kjv");
    expect(answer).toMatchObject({ found: false, reason: "too_long" });
    expect(noted).toEqual(["kjv/RUT", "kjv/GEN"]);
  });
});

describe("the shipped source", () => {
  const folder = fileURLToPath(new URL("./", import.meta.url));
  // The scripts in make/ run by hand and are never shipped.
  const shipped = readdirSync(folder, { recursive: true, encoding: "utf8" })
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts") && !path.startsWith("make/"));
  const sources = shipped.map((path) => ({ path, source: readFileSync(`${folder}${path}`, "utf8") }));
  const holding = (pattern: RegExp) => sources.filter(({ source }) => pattern.test(source)).map(({ path }) => path);

  it("names a book's file only in the table of imports", () => {
    expect(shipped).toContain("look-up.ts");
    expect(holding(/["'`][^"'`\n]*\b(web|kjv)\/[^"'`\n]*["'`]/)).toEqual(["text/load.ts"]);
  });

  it("needs no Node API", () => {
    expect(holding(/["']node:/)).toEqual([]);
  });

  // The package's own root export brings the contract too.
  const VALUE_IMPORT =
    /^(?!import type ).*["'](?:[./]*\/contract(?:\/[^"']*)?|@swistory\/story-engine(?:\/contract(?:\/[^"']*)?)?)["']/m;

  it.each([
    'import { a } from "../contract";',
    'import { a } from "../contract/text";',
    'import { a } from "@swistory/story-engine";',
    'export * from "@swistory/story-engine/contract";',
    'const a = await import("@swistory/story-engine/contract/text");',
  ])("would see %s", (line) => {
    expect(VALUE_IMPORT.test(line)).toBe(true);
  });

  it.each(['import type { a } from "@swistory/story-engine";', 'import { a } from "@swistory/story-engine/bible";'])(
    "would pass %s",
    (line) => {
      expect(VALUE_IMPORT.test(line)).toBe(false);
    },
  );

  it("imports the contract only as types", () => {
    expect(holding(VALUE_IMPORT)).toEqual([]);
  });
});
