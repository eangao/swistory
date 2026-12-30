import { wordSet, wordsIn } from "./name-words";

const HIS_NAME = /\b(god|yahweh|jehovah|almighty|most high|heavenly father|father (in|of) heaven)\b/;
// Every word of the name has to be one of these, or it is somebody else's: "Angel of God", "God's people".
const WORDS = wordSet(
  "the our my lord god yahweh jehovah father almighty most high holy living eternal everlasting creator king voice of in heaven heavenly himself mighty",
);

// "of Abraham, Isaac, and Jacob", also with "the God of" before each. Only here is a man's name, or
// an "and", a part of God's own name: "Abraham and God" are two.
const OF_THE_FATHERS =
  /\bof (abraham|isaac|jacob|israel)\b(( and)?( the)?( god of)? (abraham|isaac|jacob|israel)\b)*/g;

/**
 * Whether a character is God the Father, who is never drawn, in any kind of story. "The Father" is
 * not enough: it is also the father of the lost son. Nor is "The Lord", which may be Jesus.
 */
export function isGod(name: string): boolean {
  const words = wordsIn(name.replace(/\([^)]*\)/g, " ")).join(" ").replace(OF_THE_FATHERS, " ");
  return HIS_NAME.test(words) && wordsIn(words).every((word) => WORDS.has(word));
}
