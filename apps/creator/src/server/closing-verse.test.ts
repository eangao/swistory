import { lookUpClosingVerse } from "@swistory/story-engine/bible";
import { TRANSLATION_LABELS } from "@/lib/labels";
import { closingVerseOf } from "./closing-verse";

describe("closingVerseOf", () => {
  it("has the lookup's words, its tidy reference, and the Bible's name", async () => {
    const found = await lookUpClosingVerse("psalm 23:1", "kjv");
    if (!found.found) throw new Error("The verse was not found");

    expect(await closingVerseOf({ closingVerseRef: "psalm 23:1", translation: "kjv" })).toEqual({
      reference: found.reference,
      words: found.text,
      bible: TRANSLATION_LABELS.kjv,
    });
  });

  it("keeps a reference that is not found as typed, with no words", async () => {
    expect(await closingVerseOf({ closingVerseRef: "psalm 999:1", translation: "web" })).toEqual({
      reference: "psalm 999:1",
      words: null,
      bible: TRANSLATION_LABELS.web,
    });
  });

  it("is null for a book with no closing verse", async () => {
    expect(await closingVerseOf({ closingVerseRef: null, translation: "web" })).toBeNull();
  });
});
