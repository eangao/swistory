import type { StoryKind } from "../contract";
import { wordSet, wordsIn } from "./name-words";

const HIS_NAMES = wordSet("jesus christ");
// The words that may stand before his name. Any other makes it somebody else's: "Mary, the mother
// of Jesus". A new way to write his name is one word more here.
const BEFORE = wordSet(
  "the our a baby infant newborn toddler little young boy child twelve 12 year old adult grown man risen resurrected living holy lord king master rabbi good shepherd teacher healer savior saviour messiah",
);
const POSSESSIVE = /^(jesus|christ)'s?$/;
// Two other men of the Bible with the same name.
const OTHER_MEN = wordSet("barabbas justus");

/** Whether a name starts with his, after the words that may stand before it. What follows may be anything. */
function isHisName(name: string): boolean {
  const all = wordsIn(name);
  const first = all.findIndex((word) => HIS_NAMES.has(word));
  if (first === -1 || all.some((word) => OTHER_MEN.has(word))) return false;
  // "Jesus Christ's disciple"
  if (POSSESSIVE.test(all[first + 1] ?? "")) return false;
  return all.slice(0, first).every((word) => BEFORE.has(word));
}

/** A name that no child has, such as "Jesus Christ". */
const isOnlyHis = (name: string) =>
  isHisName(name) && wordsIn(name).some((word) => word === "christ" || word === "nazareth");

/** Whether a character is Jesus. Outside a Bible story a child may simply be called Jesus. */
export const isJesus = (kind: StoryKind | undefined, name: string): boolean =>
  kind === "bible" ? isHisName(name) : isOnlyHis(name);

/**
 * Whether a text names Jesus, such as a picture of him on a wall. `characters` are the names in the
 * book: with a child called Jesus among them, that name means the child, and only "Christ" means him.
 */
export function namesJesus(text: string, characters: string[] = []): boolean {
  // "Jesus" or "Jesus Rivera", but not "Jesus Christ".
  const hasNamesake = characters.some((name) => wordsIn(name)[0] === "jesus" && !isOnlyHis(name));
  return wordsIn(text).some((word) => {
    const name = word.replace(/'s?$/, "").replace(/^'/, "");
    return name === "christ" || (name === "jesus" && !hasNamesake);
  });
}
