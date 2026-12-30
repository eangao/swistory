import type { StoryKind } from "../contract";

const words = (list: string) => new Set(list.split(/\s+/));

const HIS_NAMES = words("jesus christ");
// The words that may stand around his name. One that is in neither list makes it somebody else's
// name: "Mary, the mother of Jesus". A new way to write his name is one word more here.
const BEFORE = words(
  "the our a baby infant newborn little young boy child twelve 12 year old adult risen living holy lord king good shepherd teacher savior saviour messiah",
);
const AFTER = words(
  "the our a an as at of in age aged baby infant newborn little young boy child twelve 12 year years old adult grown man risen living holy lord king good shepherd teacher healer carpenter savior saviour messiah son god lamb nazareth galilee nazarene",
);
// Two other men of the Bible with the same name.
const OTHER_MEN = /\b(barabbas|justus)\b/i;

/** The words of a text, small and without accents. An apostrophe stays: "Jesus' friend" is not Jesus. */
const wordsIn = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("’", "'")
    .split(/[^\p{L}\p{N}']+/u)
    .filter(Boolean);

function isHisName(name: string): boolean {
  const all = wordsIn(name);
  const first = all.findIndex((word) => HIS_NAMES.has(word));
  if (first === -1) return false;
  return (
    all.slice(0, first).every((word) => BEFORE.has(word)) &&
    all.slice(first).every((word) => HIS_NAMES.has(word) || AFTER.has(word))
  );
}

/** Whether a character is Jesus. Only in a Bible story: elsewhere a child may simply have that name. */
export function isJesus(kind: StoryKind | undefined, name: string): boolean {
  if (kind !== "bible" || OTHER_MEN.test(name)) return false;
  // What is in brackets may be anything, such as "Jesus (teaching)".
  return isHisName(name) || isHisName(name.replace(/\([^)]*\)/g, " "));
}

/**
 * Whether a text names Jesus, such as a picture of him on a wall. `characters` are the names in the
 * book: with a child called Jesus among them, that name means the child, and only "Christ" means him.
 */
export function namesJesus(text: string, characters: string[] = []): boolean {
  // "Jesus" or "Jesus Rivera", but not "Jesus Christ".
  const hasNamesake = characters.some((name) => {
    const all = wordsIn(name);
    return all[0] === "jesus" && (all.length === 1 || !isHisName(name));
  });
  return wordsIn(text).some((word) => {
    const name = word.replace(/'s?$/, "").replace(/^'/, "");
    return name === "christ" || (name === "jesus" && !hasNamesake);
  });
}
