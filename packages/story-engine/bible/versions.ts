/**
 * The other Bible versions a person may name. Ours are here too, so that they are set aside at the
 * end of a reference and never reported. `endOnly`: the short name is an
 * everyday word. `fullNameAtEndOnly`: the full name is made of everyday words.
 */
type Version = { short: string; names: string[]; endOnly?: true; fullNameAtEndOnly?: true };

const VERSIONS: Version[] = [
  { short: "NIV", names: ["New International Version"] },
  { short: "NIrV", names: ["New International Reader's Version"] },
  { short: "NKJV", names: ["New King James Version"] },
  { short: "ESV", names: ["English Standard Version"] },
  { short: "NLT", names: ["New Living Translation"] },
  { short: "NASB", names: ["New American Standard Bible"] },
  { short: "CSB", names: ["Christian Standard Bible"] },
  { short: "HCSB", names: ["Holman Christian Standard Bible"] },
  { short: "NRSV", names: ["New Revised Standard Version"] },
  { short: "NRSVUE", names: ["New Revised Standard Version Updated Edition"] },
  { short: "RSV", names: ["Revised Standard Version"] },
  { short: "ASV", names: ["American Standard Version"] },
  { short: "GNT", names: ["Good News Translation"] },
  { short: "GNB", names: ["Good News Bible"] },
  { short: "NAB", names: ["New American Bible"] },
  { short: "NABRE", names: ["New American Bible Revised Edition"] },
  { short: "NJB", names: ["New Jerusalem Bible"] },
  { short: "CEV", names: ["Contemporary English Version"] },
  { short: "NCV", names: ["New Century Version"] },
  { short: "ICB", names: ["International Children's Bible"] },
  { short: "NET", names: ["New English Translation"], endOnly: true },
  { short: "AMP", names: ["Amplified Bible"], endOnly: true },
  { short: "MSG", names: ["The Message"], endOnly: true, fullNameAtEndOnly: true },
  { short: "TLB", names: ["The Living Bible"], fullNameAtEndOnly: true },
  { short: "KJV", names: ["King James Version", "King James Bible"] },
  { short: "WEB", names: ["World English Bible"] },
];

const OURS = new Set(["KJV", "WEB"]);

/** Every way of naming a version at the end of a reference, longest first, in lower case. */
const AT_END = VERSIONS.flatMap(({ short, names }) =>
  [short, ...names].map((name) => [name.toLowerCase(), OURS.has(short) ? null : short] as const),
).sort(([a], [b]) => b.length - a.length);
const BY_NAME = new Map(AT_END);

// Spaces made single and the curly apostrophe made plain, so one spelling of each name is enough.
const tidy = (text: string) => text.replace(/\s+/g, " ").replaceAll("’", "'").trim();

const elsewhere = VERSIONS.filter(({ short }) => !OURS.has(short));
const fullNames = elsewhere.filter(({ fullNameAtEndOnly }) => !fullNameAtEndOnly).flatMap(({ names }) => names);
// NET, AMP and MSG are everyday words in capitals.
const shortNames = elsewhere.filter(({ endOnly }) => !endOnly).map(({ short }) => short);

// Longest first, so that "New American Bible Revised Edition" is not read as "New American Bible".
const wholeWords = (words: string[], flags: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${[...words].sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\p{N}])`,
    flags,
  );
const FULL_NAME = wholeWords(fullNames, "iu");
// Capitals only: in other text "niv" is not the version.
const SHORT_NAME = wholeWords([...shortNames, "NIRV"], "u");

/** The first other version named anywhere in a text, by its short name. A hint for a notice only. */
export function findOtherVersion(text: string): string | null {
  const plain = tidy(text);
  const full = FULL_NAME.exec(plain);
  const short = SHORT_NAME.exec(plain);
  if (full && (!short || full.index <= short.index)) return BY_NAME.get(full[0].toLowerCase()) ?? null;
  return short ? (BY_NAME.get(short[0].toLowerCase()) ?? null) : null;
}

/** Sets aside a version named at the end of a reference, in brackets or not. */
export function takeVersionOff(reference: string): { rest: string; otherVersion: string | null } {
  const text = tidy(reference);
  if (text.endsWith(")")) {
    const open = text.lastIndexOf("(");
    const short = BY_NAME.get(text.slice(open + 1, -1).trim().toLowerCase());
    if (open >= 0 && short !== undefined) return { rest: text.slice(0, open).trim(), otherVersion: short };
    return { rest: text, otherVersion: null };
  }
  for (const [name, short] of AT_END) {
    if (text.slice(-name.length - 1).toLowerCase() === ` ${name}`) {
      return { rest: text.slice(0, -name.length - 1), otherVersion: short };
    }
  }
  return { rest: text, otherVersion: null };
}
