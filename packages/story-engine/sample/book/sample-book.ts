import type { ApprovedBook, FileRef, Narration, Page } from "../../contract";
import narration from "./narration.json";
import { sampleDraft } from "./shepherd";

// The whole sample book as an approved Book, for a screen or a test with no database. The terminal
// stage replaces narration.json and the page-<n>.mp3 files with a real voice; nothing here changes.

const id = (n: number) => `5a3b1e00-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const SAMPLE_VOICE_ID = "sample";

const picture = (name: string): FileRef => ({
  key: `sample/${name}.png`,
  mimeType: "image/png",
  width: 1024,
  height: 768,
});

// Placed by hand on the placeholder pictures; the other pages react to a tap anywhere.
const SPOTS: Record<number, NonNullable<Page["tapTarget"]["spot"]>> = {
  3: { x: 0.15, y: 0.71, radius: 0.09 },
  4: { x: 0.66, y: 0.82, radius: 0.12 },
};

const narrationOf = (pageNumber: number): Narration => ({
  voiceId: SAMPLE_VOICE_ID,
  audio: { key: `sample/page-${pageNumber}.mp3`, mimeType: "audio/mpeg", width: null, height: null },
  ...narration[`page-${pageNumber}` as keyof typeof narration],
  stale: false,
});

export const sampleBook: ApprovedBook = {
  id: id(1),
  ownerId: id(2),
  kind: sampleDraft.kind,
  title: sampleDraft.title,
  scriptureRef: sampleDraft.scriptureRef,
  value: sampleDraft.value,
  closingVerseRef: sampleDraft.closingVerseRef,
  translation: "web",
  questions: sampleDraft.questions,
  ageBand: "3-5",
  pageCount: 6,
  styleId: "soft-watercolor",
  idea: "the lost sheep story, make it gentle",
  storyPlan:
    "Retell the parable of the lost sheep from Luke 15:3-7 for ages 3 to 5, in 6 short pages. A shepherd cares for one hundred sheep. One sheep is lost, so he leaves the ninety-nine and goes to look for it. He finds it, lifts it onto his shoulders, and carries it home. He asks his friends to be happy with him, for heaven is happy when one person comes back to God. Keep the tone warm and gentle, with nothing frightening.",
  language: "en",
  visibility: "only_me",
  state: "approved",
  faithfulness: [],
  cover: {
    illustrationPrompt: sampleDraft.cover.illustrationPrompt,
    art: picture("cover"),
    artState: "ready",
    titled: null,
    titlePosition: "top",
    showReference: true,
    approved: true,
  },
  characters: sampleDraft.characters.map((character, index) => ({
    ...character,
    id: id(10 + index),
    position: index + 1,
    reference: picture(["the-shepherd", "the-little-sheep"][index]!),
    referenceState: "ready",
  })),
  pages: sampleDraft.pages.map((page, index) => ({
    id: id(101 + index),
    pageNumber: index + 1,
    text: page.text,
    illustrationPrompt: page.illustrationPrompt,
    picture: picture(`page-${index + 1}`),
    pictureState: "ready",
    tapTarget: { ...page.tapTarget, spot: SPOTS[index + 1] ?? null },
    approved: true,
    narrations: [narrationOf(index + 1)],
  })),
  createdAt: new Date("2026-12-24T00:00:00Z"),
  updatedAt: new Date("2026-12-24T00:00:00Z"),
};
