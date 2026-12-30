import { wordSet, wordsIn } from "./name-words";

const HIS_NAME = /\b(god|yahweh|jehovah|almighty|most high|heavenly father|father (in|of) heaven)\b/;
// Every word of the name has to be one of these, or it is somebody else's: "Angel of God", "God's people".
const WORDS = wordSet(
  "the our my lord god yahweh jehovah father almighty most high holy living eternal everlasting creator king voice of in heaven heavenly israel abraham isaac jacob and",
);

/**
 * Whether a character is God the Father, who is never drawn, in any kind of story. "The Father" is
 * not enough: it is also the father of the lost son. Nor is "The Lord", which may be Jesus.
 */
export function isGod(name: string): boolean {
  const words = wordsIn(name.replace(/\([^)]*\)/g, " "));
  return HIS_NAME.test(words.join(" ")) && words.every((word) => WORDS.has(word));
}
