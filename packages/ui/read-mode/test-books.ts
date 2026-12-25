import { toBookView, type BookView } from "@swistory/story-engine";
import { honestyDraft, longestPage, sampleBook } from "@swistory/story-engine/sample/book";
import { toReadBook, type ReadBook } from "./read-book";

// The books the Read mode tests read.

export function shepherdView(): Promise<BookView> {
  return toBookView(sampleBook, (key) => `/files/${key}`);
}

export async function shepherd(): Promise<ReadBook> {
  return toReadBook(await shepherdView(), { voiceId: "sample" });
}

/** The character-building story on the sample's pictures, with no voice. */
export async function honesty(): Promise<ReadBook> {
  const view = await shepherdView();
  const { title, kind, scriptureRef, value, closingVerseRef, questions, pages } = honestyDraft;
  return toReadBook(
    {
      ...view,
      title,
      kind,
      scriptureRef,
      value,
      closingVerseRef,
      questions,
      pages: pages.map((page, index) => ({
        ...view.pages[index]!,
        text: page.text,
        illustrationPrompt: page.illustrationPrompt,
        // The sample's spots belong to what is in its own story.
        tapTarget: { ...page.tapTarget, spot: null },
        narrations: [],
      })),
    },
    { voiceId: "sample" },
  );
}

/** The sample with the fullest page there can be as its only page. */
export async function longest(): Promise<ReadBook> {
  const view = await shepherdView();
  const page = { ...longestPage, picture: view.pages[0]!.picture, narrations: [] };
  return toReadBook({ ...view, ageBand: "9-12", pages: [page] }, { voiceId: "sample" });
}
