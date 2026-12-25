import type { StoryKind } from "../../contract";

// Other words for each page of the two sample stories: what the mock answers to "Rewrite words".
export const REWRITES: Record<StoryKind, readonly string[]> = {
  bible: [
    "This is a story Jesus told. Once a shepherd had one hundred sheep. He knew them all.",
    "But one little sheep was missing! The shepherd counted ninety-nine.",
    "So he left the ninety-nine, and off he went to find his one lost sheep.",
    "He searched and searched. There it was! The shepherd was so glad.",
    "Up onto his shoulders went the little sheep, and he carried it home.",
    "“Come and be glad with me! I found my sheep!” Heaven is glad too, when one person comes back to God.",
  ],
  character: [
    "On Grandmother's shelf stood a tall blue jar. Hannah thought it was beautiful.",
    "Hannah stretched up to touch it. Oh no! Down it fell, and it broke.",
    "“It was the cat,” Hannah said. All day long she felt sad inside.",
    "At bedtime Hannah talked to God. Then she got up to find Grandmother.",
    "“It was me. I broke your jar, and I told a lie. I am sorry.”",
    "Grandmother hugged her. “I am glad you told the truth,” she said, and Hannah smiled.",
  ],
};
