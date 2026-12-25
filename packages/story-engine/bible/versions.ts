/**
 * The other Bible versions a person may name. Ours are here too, so that they are set aside at the
 * end of a reference and never reported. `also`: more short names, written in capitals like the first.
 * `endOnly`: the short name is an everyday word, or someone's initials. `endNames`: full names made
 * of everyday words, so looked for only at the end of a reference.
 */
type Version = { short: string; also?: string[]; names: string[]; endOnly?: true; endNames?: string[] };

const VERSIONS: Version[] = [
  { short: "NIV", also: ["NIV84", "NIVUK"], names: ["New International Version"] },
  { short: "NIrV", also: ["NIRV"], names: ["New International Reader's Version"] },
  { short: "TNIV", names: ["Today's New International Version"] },
  { short: "NKJV", names: ["New King James Version", "New King James Bible"], endNames: ["New King James"] },
  { short: "ESV", also: ["ESVUK"], names: ["English Standard Version"] },
  { short: "NLT", names: ["New Living Translation"] },
  {
    short: "NASB",
    also: ["NASB1995", "NASB95"],
    names: ["New American Standard Bible", "New American Standard Version"],
    endNames: ["New American Standard"],
  },
  { short: "CSB", names: ["Christian Standard Bible"] },
  { short: "HCSB", names: ["Holman Christian Standard Bible"] },
  { short: "NRSV", also: ["NRSVCE"], names: ["New Revised Standard Version"] },
  { short: "NRSVUE", names: ["New Revised Standard Version Updated Edition"] },
  { short: "RSV", also: ["RSVCE"], names: ["Revised Standard Version"] },
  { short: "ASV", names: ["American Standard Version"] },
  { short: "GNT", names: ["Good News Translation"] },
  { short: "GNB", names: ["Good News Bible"] },
  { short: "NAB", names: ["New American Bible"] },
  { short: "NABRE", names: ["New American Bible Revised Edition"] },
  { short: "JB", names: ["Jerusalem Bible"], endOnly: true },
  { short: "NJB", names: ["New Jerusalem Bible"] },
  { short: "CEV", names: ["Contemporary English Version"] },
  { short: "CEB", names: [], endNames: ["Common English Bible"] },
  { short: "NCV", names: ["New Century Version"] },
  { short: "ICB", names: ["International Children's Bible"] },
  { short: "LSB", names: ["Legacy Standard Bible"] },
  { short: "BSB", names: ["Berean Standard Bible"] },
  { short: "YLT", names: ["Young's Literal Translation"] },
  { short: "GW", names: ["God's Word Translation"], endOnly: true },
  { short: "DRA", names: ["Douay-Rheims Bible", "Douay-Rheims"] },
  { short: "REB", names: ["Revised English Bible"] },
  { short: "NEB", names: [], endNames: ["New English Bible"] },
  { short: "ERV", names: ["Easy-to-Read Version"] },
  { short: "KJ21", names: ["21st Century King James Version"] },
  { short: "TPT", names: ["The Passion Translation"] },
  { short: "MEV", names: [], endNames: ["Modern English Version"] },
  { short: "TLB", names: [], endNames: ["The Living Bible"] },
  { short: "NET", names: [], endNames: ["New English Translation"], endOnly: true },
  { short: "AMP", names: ["Amplified Bible"], endOnly: true },
  { short: "MSG", names: [], endNames: ["The Message"], endOnly: true },
  { short: "KJV", names: ["King James Version", "King James Bible", "King James"] },
  { short: "WEB", names: ["World English Bible"] },
];

const OURS = new Set(["KJV", "WEB"]);

/** Every way of naming a version at the end of a reference, longest first, in lower case. */
const AT_END = VERSIONS.flatMap(({ short, also = [], names, endNames = [] }) =>
  [short, ...also, ...names, ...endNames].map((name) => [name.toLowerCase(), OURS.has(short) ? null : short] as const),
).sort(([a], [b]) => b.length - a.length);
const BY_NAME = new Map(AT_END);

// Words that begin or lengthen a version's name. No book ends in one.
const NAME_WORDS = new Set(
  "new newer revised updated standard american english modern international contemporary century 21st".split(" "),
);

// Spaces, hyphens and the curly apostrophe made plain, so one spelling of each name is enough.
const tidy = (text: string) =>
  text.replace(/\s+/g, " ").replace(/[\u2010\u2011]/g, "-").replaceAll("’", "'").trim();

const elsewhere = VERSIONS.filter(({ short }) => !OURS.has(short));
const fullNames = elsewhere.flatMap(({ names }) => names);
// NET, AMP, MSG, GW and JB are everyday words, or initials, in capitals.
const shortNames = elsewhere.filter(({ endOnly }) => !endOnly).flatMap(({ short, also = [] }) => [short, ...also]);

// Longest first, so that "New American Bible Revised Edition" is not read as "New American Bible".
const wholeWords = (words: string[], flags: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${[...words].sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\p{N}])`,
    flags,
  );
const FULL_NAME = wholeWords(fullNames, "iu");
// Capitals only: in other text "niv" is not the version.
const SHORT_NAME = wholeWords(shortNames, "u");

/** The first other version named anywhere in a text, by its short name. A hint for a notice only. */
export function findOtherVersion(text: string): string | null {
  const plain = tidy(text);
  const full = FULL_NAME.exec(plain);
  const short = SHORT_NAME.exec(plain);
  if (full && (!short || full.index <= short.index)) return BY_NAME.get(full[0].toLowerCase()) ?? null;
  return short ? (BY_NAME.get(short[0].toLowerCase()) ?? null) : null;
}

const CLOSERS: Record<string, string> = { ")": "(", "]": "[" };
const withoutComma = (text: string) => (text.endsWith(",") ? text.slice(0, -1).trim() : text);

/**
 * Sets aside a version named at the end of a reference: after a space or a comma, or in brackets.
 * One closing full stop is dropped. Nothing is taken from right after a ";": "Ruth; Jb" is Job.
 */
export function takeVersionOff(reference: string): { rest: string; otherVersion: string | null } {
  const plain = tidy(reference);
  const text = plain.endsWith(".") ? plain.slice(0, -1).trim() : plain;
  const asItIs = { rest: text, otherVersion: null };
  const opener = CLOSERS[text.slice(-1)];
  if (opener) {
    const open = text.lastIndexOf(opener);
    const short = BY_NAME.get(text.slice(open + 1, -1).trim().toLowerCase());
    const before = text.slice(0, open).trim();
    if (open < 0 || short === undefined || before.endsWith(";")) return asItIs;
    return { rest: withoutComma(before), otherVersion: short };
  }
  for (const [name, short] of AT_END) {
    if (text.slice(-name.length - 1).toLowerCase() !== ` ${name}`) continue;
    const before = text.slice(0, -name.length - 1);
    if (before.endsWith(";")) return asItIs;
    const rest = withoutComma(before);
    // Only the tail of a longer name, such as "Revised King James": never read as the shorter one.
    if (NAME_WORDS.has(rest.slice(rest.lastIndexOf(" ") + 1).toLowerCase())) return asItIs;
    return { rest, otherVersion: short };
  }
  return asItIs;
}
