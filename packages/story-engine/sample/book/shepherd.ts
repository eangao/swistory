import type { StoryDraft } from "../../contract";

// The sample book: Luke 15:3-7, retold for ages 3 to 5. It follows the passage and adds no event.
// Changing a page's words means changing its narration too (narration.json and the sound file).
export const sampleDraft: StoryDraft = {
  title: "The Shepherd and the One Lost Sheep",
  kind: "bible",
  scriptureRef: "Luke 15:3-7",
  value: null,
  characters: [
    {
      name: "The shepherd",
      description:
        "A kind man in his thirties with a short dark beard, a red-brown robe with a rope belt, sandals, and a tall wooden staff.",
    },
    {
      name: "The little sheep",
      description:
        "A small young sheep with fluffy white wool, a dark face and dark legs, and bright curious eyes.",
    },
  ],
  cover: {
    illustrationPrompt:
      "The shepherd stands on a green hill with his wooden staff, and the little sheep stands close beside him under a wide, calm sky.",
  },
  pages: [
    {
      text: "Jesus told this story. A shepherd had one hundred sheep, and he cared for every one.",
      illustrationPrompt:
        "The shepherd stands on a sunny green hill with his wooden staff, watching over a large flock of white sheep eating grass.",
      tapTarget: { label: "the shepherd", object: "the shepherd with his wooden staff" },
    },
    {
      text: "One day, one little sheep was lost. Now there were only ninety-nine.",
      illustrationPrompt:
        "The shepherd stands beside his flock and looks worried. Small hoof prints lead away over the hill.",
      tapTarget: { label: "the little hoof prints", object: "the trail of small hoof prints" },
    },
    {
      text: "The shepherd left the ninety-nine and went to look for the one lost sheep.",
      illustrationPrompt:
        "The shepherd walks along a path over the hills in warm evening light, with his flock small in the distance behind him.",
      tapTarget: { label: "the other sheep", object: "the small flock in the distance" },
    },
    {
      text: "He looked and looked until he found it. How happy he was!",
      illustrationPrompt:
        "The shepherd lifts his arms with joy as he finds the little sheep standing beside some large grey rocks.",
      tapTarget: { label: "the lost sheep", object: "the little sheep beside the rocks" },
    },
    {
      text: "He lifted the sheep onto his shoulders and carried it all the way home.",
      illustrationPrompt:
        "The shepherd smiles and carries the little sheep across his shoulders, walking toward a small house.",
      tapTarget: { label: "the shepherd's house", object: "the small house on the hill" },
    },
    {
      text: "“Be happy with me!” he told his friends. “I found my sheep!” Heaven is happy when one person comes back to God.",
      illustrationPrompt:
        "The shepherd and his friends and neighbors stand together outside his house under the evening stars, smiling, with the little sheep in front of them.",
      tapTarget: { label: "the happy friends", object: "the friends and neighbors" },
    },
  ],
  closingVerseRef: null,
  questions: [
    "Why did he go to look for just one sheep?",
    "How did the shepherd feel when he found his sheep?",
    "Who looks after you?",
  ],
};
