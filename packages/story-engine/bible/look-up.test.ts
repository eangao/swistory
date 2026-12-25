import { CAPABILITY_METHODS } from "../contract";
import type { Translation } from "../contract";
import { honestyDraft, sampleDraft } from "../sample/book";
import { type BookId, BOOKS } from "./books";
import { lookUpClosingVerse, lookUpPassage } from "./index";
import { MAX_PASSAGE_TEXT } from "./look-up";
import { loadBook } from "./text/load";

const BOTH: Translation[] = ["web", "kjv"];
// Reads both whole Bibles, which runs past the default five seconds on a busy computer.
const WHOLE_BIBLE = { timeout: 30_000 };

async function found(reference: string, translation: Translation) {
  const answer = await lookUpPassage(reference, translation);
  if (!answer.found) throw new Error(`${reference} (${translation}): ${answer.reason}`);
  return answer;
}

async function refusal(reference: string, translation: Translation, look = lookUpPassage) {
  const answer = await look(reference, translation);
  return answer.found ? `found ${answer.reference}` : answer.reason;
}

/** The words of some verses of one chapter, from the committed text, joined as the lookup joins them. */
async function words(translation: Translation, book: BookId, chapter: number, from: number, to = from) {
  const verses = (await loadBook[translation][book]()).default[chapter - 1]!;
  return verses
    .slice(from - 1, to)
    .filter((text) => text)
    .join(" ");
}

describe("a passage that is real", () => {
  const references = [
    "Luke 15:3-7",
    "Genesis 6-9",
    "1 Samuel 17",
    "Ephesians 4:25",
    "Mark 4:35-41",
    "Matthew 21:1-11",
    "Psalm 23:1",
    ...[sampleDraft, honestyDraft]
      .flatMap((draft) => [draft.scriptureRef, draft.closingVerseRef])
      .filter((reference) => reference !== null),
  ];

  it.each(references.flatMap((reference) => BOTH.map((translation) => [reference, translation] as const)))(
    "%s resolves in %s",
    async (reference, translation) => {
      const answer = await found(reference, translation);
      expect(answer.reference).toBe(reference);
      expect(answer.translation).toBe(translation);
      expect(answer.text).not.toBe("");
      expect(answer.absent).toEqual([]);
      expect(answer.otherVersion).toBeNull();
    },
  );

  it.each(BOTH)("gives each verse with its place, and the words without numbers (%s)", async (translation) => {
    const answer = await found("Luke 15:3-7", translation);
    expect(answer.verses).toHaveLength(5);
    expect(answer.verses[0]).toEqual({
      book: "Luke",
      chapter: 15,
      verse: 3,
      text: await words(translation, "LUK", 15, 3),
    });
    expect(answer.text).toBe(await words(translation, "LUK", 15, 3, 7));
  });

  it.each(BOTH)("puts a blank line between passages, in the order asked (%s)", async (translation) => {
    const first = await words(translation, "LUK", 15, 3, 7);
    const second = await words(translation, "LUK", 15, 11, 32);
    expect((await found("Luke 15:3-7, 11-32", translation)).text).toBe(`${first}\n\n${second}`);
    const back = await found("Luke 15:11-32; 15:3-7", translation);
    expect(back.text).toBe(`${second}\n\n${first}`);
    expect(back.verses[0]!.verse).toBe(11);
  });

  it("goes on across a chapter's end with one space", async () => {
    const answer = await found("Luke 1:80-2:2", "web");
    expect(answer.text).toBe(`${await words("web", "LUK", 1, 80)} ${await words("web", "LUK", 2, 1, 2)}`);
    expect(answer.verses.map(({ chapter, verse }) => `${chapter}:${verse}`)).toEqual(["1:80", "2:1", "2:2"]);
  });

  it("answers with the tidy form, and names the book of a psalm Psalms", async () => {
    const answer = await found("ps  23 : 1", "kjv");
    expect(answer.reference).toBe("Psalm 23:1");
    expect(answer.verses[0]!.book).toBe("Psalms");
  });

  it.each(["Daniel 3:1-30", "Esther 10"])("reads %s as the 66 books number it", async (reference) => {
    for (const translation of BOTH) expect((await found(reference, translation)).reference).toBe(reference);
  });
});

describe("a place that is not real", () => {
  it.each([
    ["no_such_chapter", ["Luke 30", "Luke 0:1", "Psalm 152", "Daniel 15", "Daniel 12-15", "Esther 17", "Jude 2:1"]],
    [
      "no_such_verse",
      [
        "Luke 15:90",
        "Luke 15:3-90",
        "Luke 15:0",
        "Luke 15:1000",
        "Luke 15:90-16:3",
        "Daniel 3:101",
        "Romans 14:27",
        "Romans 16:28",
      ],
    ],
    [
      "not_in_our_bibles",
      [
        "Tobit 4:15",
        "Psalm 151",
        "Psalm 151:1",
        "Psalms 150-151",
        "Daniel 3:31",
        "Daniel 3:1-100",
        "Daniel 13",
        "Daniel 14:5",
        "Daniel 12-13",
        "Esther 10:4",
        "Esther 10:3-5",
        "Esther 11",
        "Esther 16:24",
      ],
    ],
    ["unreadable", ["the lost sheep", "Luke 15:7-3"]],
    ["no_such_book", ["Dragons 3:1"]],
  ])("is %s", async (reason, references) => {
    for (const reference of references) {
      for (const translation of BOTH) expect([reference, await refusal(reference, translation)]).toEqual([reference, reason]);
    }
  });

  it("is never a tidy form of a huge number", async () => {
    expect(await refusal(`Luke 15:${"9".repeat(30)}`, "web")).toBe("unreadable");
  });

  it("is judged passage by passage, left to right", async () => {
    expect(await refusal("Luke 30; Luke 15:90", "web")).toBe("no_such_chapter");
    expect(await refusal("Luke 15:90; Daniel 13", "web")).toBe("no_such_verse");
    expect(await refusal("Daniel 13; Luke 30", "web")).toBe("not_in_our_bibles");
  });
});

describe("a verse one Bible does not have", () => {
  it.each([
    "Luke 17:36",
    "Acts 8:37",
    "Acts 15:34",
    "Acts 24:7",
    "Romans 16:25",
    "Romans 16:26",
    "Romans 16:27",
    "Romans 16:25-27",
  ])("%s is absent in the WEB and found in the KJV", async (reference) => {
    expect(await refusal(reference, "web")).toBe("absent_here");
    expect((await found(reference, "kjv")).absent).toEqual([]);
  });

  it.each(["Romans 14:24", "Romans 14:25", "Romans 14:26", "Romans 14:24-26"])(
    "%s is absent in the KJV and found in the WEB",
    async (reference) => {
      expect(await refusal(reference, "kjv")).toBe("absent_here");
      expect((await found(reference, "web")).absent).toEqual([]);
    },
  );

  it("is skipped inside a longer passage, which stays one run", async () => {
    const answer = await found("Acts 8:26-40", "web");
    expect(answer.absent).toEqual(["Acts 8:37"]);
    expect(answer.verses).toHaveLength(14);
    expect(answer.text).toBe(await words("web", "ACT", 8, 26, 40));
    expect(answer.text).not.toContain("\n");
    expect(answer.text).not.toContain("  ");
  });

  it("is listed when a whole chapter is asked for", async () => {
    const answer = await found("Romans 14", "kjv");
    expect(answer.absent).toEqual(["Romans 14:24", "Romans 14:25", "Romans 14:26"]);
    expect(answer.text).toBe(await words("kjv", "ROM", 14, 1, 23));
  });

  it("is listed at the end of the WEB's Romans 16", async () => {
    const answer = await found("Romans 16", "web");
    expect(answer.absent).toEqual(["Romans 16:25", "Romans 16:26", "Romans 16:27"]);
    expect(answer.text).toBe(await words("web", "ROM", 16, 1, 24));
  });

  it("is listed at the start of a passage across chapters", async () => {
    const answer = await found("Romans 14:26-15:1", "kjv");
    expect(answer.absent).toEqual(["Romans 14:26"]);
    expect(answer.text).toBe(await words("kjv", "ROM", 15, 1));
  });

  it("leaves no blank line when a whole passage is absent", async () => {
    const luke = await words("web", "LUK", 2, 1);
    for (const reference of ["Acts 8:37; Luke 2:1", "Luke 2:1; Acts 8:37"]) {
      const answer = await found(reference, "web");
      expect(answer.text).toBe(luke);
      expect(answer.absent).toEqual(["Acts 8:37"]);
    }
  });
});

describe("a passage too long", () => {
  const manyVerses = Array.from({ length: 20 }, (_, i) => `${i * 2 + 1}`).join(", ");

  it.each(["Genesis 37-50", "Psalms", `Psalm 119:${manyVerses}; 119:${manyVerses}`])("%s", async (reference) => {
    for (const translation of BOTH) expect(await refusal(reference, translation)).toBe("too_long");
  });

  it("lets Joseph's story fit with a chapter left out", async () => {
    for (const translation of BOTH) await found("Genesis 37; 39-45", translation);
  });

  it("has a limit equal to the contract's own", () => {
    const { passageText } = CAPABILITY_METHODS.faithfulness.check.input.shape;
    expect(passageText.safeParse("a".repeat(MAX_PASSAGE_TEXT)).success).toBe(true);
    expect(passageText.safeParse("a".repeat(MAX_PASSAGE_TEXT + 1)).success).toBe(false);
  });

  it("puts the longest answer through the contract's schema", WHOLE_BIBLE, async () => {
    let longest = await found("Genesis 37; 39-45", "web");
    for (const reference of BOOKS.map((book) => book.name)) {
      for (const translation of BOTH) {
        const answer = await lookUpPassage(reference, translation);
        if (answer.found && answer.text.length > longest.text.length) longest = answer;
      }
    }
    const input = { scriptureRef: longest.reference, passageText: longest.text, pages: ["A page."] };
    expect(CAPABILITY_METHODS.faithfulness.check.input.safeParse(input).success).toBe(true);
  });
});

describe("a closing verse", () => {
  it.each([
    "Luke 15:3-7",
    "Proverbs 3:5, 7",
    "Proverbs 3:5; 4:5",
    "Psalm 23",
    "Genesis",
    "Acts 8:36-39",
  ])("%s is not one", async (reference) => {
    for (const translation of BOTH) {
      expect(await refusal(reference, translation, lookUpClosingVerse)).toBe("not_a_closing_verse");
    }
  });

  it.each(["Proverbs 3:5-6", "Proverbs 3:5, 6", "John 3:16-18", "Luke 1:80-2:2", "Psalm 117", "Jude 3"])(
    "%s is one",
    async (reference) => {
      for (const translation of BOTH) {
        expect(await lookUpClosingVerse(reference, translation)).toEqual(await found(reference, translation));
      }
    },
  );

  it("is refused for what is wrong with it first", async () => {
    expect(await refusal("Luke 15:90", "web", lookUpClosingVerse)).toBe("no_such_verse");
    expect(await refusal("Acts 8:37", "web", lookUpClosingVerse)).toBe("absent_here");
  });
});

describe("another version", () => {
  it("is reported with the words", async () => {
    const answer = await found("John 3:16 (NIV)", "web");
    expect(answer.reference).toBe("John 3:16");
    expect(answer.otherVersion).toBe("NIV");
  });

  it("is reported with a refusal", async () => {
    expect(await lookUpPassage("Luke 30 NIV", "web")).toEqual({
      found: false,
      reason: "no_such_chapter",
      otherVersion: "NIV",
    });
  });

  it("is never one of ours: the answer is in the translation asked for", async () => {
    const answer = await found("John 3:16 KJV", "web");
    expect(answer.otherVersion).toBeNull();
    expect(answer.translation).toBe("web");
    expect(answer.text).toBe(await words("web", "JHN", 3, 16));
  });
});

describe("a translation that is neither", () => {
  it.each(["John 3:16", "the lost sheep"])("is a throw, not an answer (%s)", async (reference) => {
    await expect(lookUpPassage(reference, "niv" as Translation)).rejects.toThrow("niv");
    await expect(lookUpClosingVerse(reference, "toString" as Translation)).rejects.toThrow("toString");
  });
});
