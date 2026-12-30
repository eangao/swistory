import type { StoryKind } from "../contract";
import { wordSet, wordsIn } from "./name-words";

const HIS_NAMES = wordSet("jesus christ");
// One of these before his name makes it somebody else's: "Mary, the mother of Jesus", "Mary with Baby
// Jesus", "The disciple who loved Jesus". A new way to join two people is one word more here.
const JOINING = wordSet("of and with to for from by in near beside who whom whose that holding carrying");
// Outside a Bible story only these may stand before his name.
const BEFORE = wordSet(
  "the our a baby infant newborn toddler little young boy child twelve 12 year old adult grown man risen resurrected living holy lord king master rabbi good shepherd teacher healer savior saviour messiah",
);
const POSSESSIVE = /^(jesus|christ)'s?$/;
// Two other men of the Bible with the same name.
const OTHER_MEN = wordSet("barabbas justus");

/** The words before his name, or null where the name is not his: "Jesus Christ's disciple", "Jesus Barabbas". */
function wordsBeforeHisName(name: string): string[] | null {
  const all = wordsIn(name.replaceAll("&", " and "));
  const first = all.findIndex((word) => HIS_NAMES.has(word));
  if (first === -1 || all.some((word) => OTHER_MEN.has(word))) return null;
  if (all.slice(0, first + 2).some((word) => POSSESSIVE.test(word))) return null;
  return all.slice(0, first);
}

/**
 * Whether a name has his with no joining word before it. Any other word may stand there, such as
 * "Crucified": in a Bible story a wrong yes is cheap, and a wrong no breaks the family's choice.
 */
const isHisName = (name: string) => wordsBeforeHisName(name)?.every((word) => !JOINING.has(word)) ?? false;

/** A name that no child has, such as "Jesus Christ". "Maria Jesus Nazareth" may be a child's. */
const isOnlyHis = (name: string) =>
  (wordsBeforeHisName(name)?.every((word) => BEFORE.has(word)) ?? false) &&
  wordsIn(name).some((word) => word === "christ" || word === "nazareth");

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

/**
 * Whether the name of a character who is not Jesus has him in it too: "Mary with Baby Jesus". A
 * child's own name does not: "Jesus Rivera", "Maria Jesus".
 */
export const hasJesusInName = (name: string): boolean => namesJesus(name, [isHisName(name) ? "Jesus" : name]);
