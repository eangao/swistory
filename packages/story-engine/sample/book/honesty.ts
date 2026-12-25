import type { StoryDraft } from "../../contract";

// The second story, for tests and the mock: the character-building kind. It has no pictures and no
// voice of its own; the mock gives it the sample book's.
export const honestyDraft: StoryDraft = {
  title: "Hannah and the Blue Jar",
  kind: "character",
  scriptureRef: null,
  value: "honesty",
  characters: [
    {
      name: "Hannah",
      description:
        "A girl of six with brown skin, two short black braids, a yellow dress, bare feet, and a red ribbon on her wrist.",
    },
    {
      name: "Grandmother",
      description:
        "A gentle woman in her sixties with silver hair in a bun, a green apron over a long grey dress, and round glasses.",
    },
  ],
  cover: { illustrationPrompt: "Hannah stands in a sunny kitchen and looks up at a tall blue jar on a wooden shelf." },
  pages: [
    {
      text: "Grandmother had a tall blue jar. Hannah loved to look at it.",
      illustrationPrompt: "Hannah looks up at a tall blue jar on a wooden shelf in a sunny kitchen.",
      tapTarget: { label: "the blue jar", object: "the tall blue jar on the shelf" },
    },
    {
      text: "One day Hannah reached too high. Crash! The jar broke on the floor.",
      illustrationPrompt: "Hannah stands with wide eyes beside the pieces of a blue jar on the kitchen floor.",
      tapTarget: { label: "the broken pieces", object: "the pieces of the jar" },
    },
    {
      text: "“The cat did it,” said Hannah. But her tummy felt heavy all day.",
      illustrationPrompt: "Hannah points at a sleepy orange cat while Grandmother listens beside the kitchen table.",
      tapTarget: { label: "the sleepy cat", object: "the orange cat" },
    },
    {
      text: "That night Hannah prayed. Then she went to find Grandmother.",
      illustrationPrompt: "Hannah kneels beside her bed with her hands folded, in soft moonlight.",
      tapTarget: { label: "the moon", object: "the moon in the window" },
    },
    {
      text: "“I broke the jar, and I did not tell the truth. I am sorry.”",
      illustrationPrompt: "Hannah stands before Grandmother's chair and speaks to her, with a small lamp beside them.",
      tapTarget: { label: "the little lamp", object: "the small lamp" },
    },
    {
      text: "Grandmother held her close. “Thank you for telling me the truth,” she said. Hannah felt light again.",
      illustrationPrompt: "Grandmother hugs Hannah in her chair, and both of them smile.",
      tapTarget: { label: "the big hug", object: "Grandmother hugging Hannah" },
    },
  ],
  closingVerseRef: "Ephesians 4:25",
  questions: ["Why did Hannah's tummy feel heavy?", "What helped Hannah tell the truth?", "When is it hard to tell the truth?"],
};
