import type { Page } from "../../contract";
import { sampleBook } from "./sample-book";

/**
 * One page at the most a page can hold: 90 words, for ages 9 to 12. It belongs to neither story;
 * lay out Read mode and the PDF against it.
 */
export const longestPage: Page = {
  id: "5a3b1e00-0000-4000-8000-000000000201",
  pageNumber: 1,
  text: "The rain had stopped before morning, and every path on the hill shone like a ribbon. Samuel pulled on his boots and hurried down to the bridge, where the whole village was already working. Some people carried stones, some carried planks, and the youngest children carried water for everyone else. Nobody asked whose fault the broken bridge was. They only asked what was needed next. By evening the last plank was in place, and Samuel walked across it, counting each neighbor who had helped, and thanking God for every one.",
  illustrationPrompt: "Neighbors of all ages mend a small wooden bridge over a stream on a bright morning after rain.",
  picture: sampleBook.pages[0]!.picture,
  pictureState: "ready",
  tapTarget: { label: "the mended bridge", object: "the wooden bridge", spot: null },
  approved: true,
  narrations: [],
};
