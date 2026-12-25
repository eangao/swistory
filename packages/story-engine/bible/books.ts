// The 66 books in Bible order, by their USFM ids.
const TABLE = [
  { id: "GEN", name: "Genesis" },
  { id: "EXO", name: "Exodus" },
  { id: "LEV", name: "Leviticus" },
  { id: "NUM", name: "Numbers" },
  { id: "DEU", name: "Deuteronomy" },
  { id: "JOS", name: "Joshua" },
  { id: "JDG", name: "Judges" },
  { id: "RUT", name: "Ruth" },
  { id: "1SA", name: "1 Samuel" },
  { id: "2SA", name: "2 Samuel" },
  { id: "1KI", name: "1 Kings" },
  { id: "2KI", name: "2 Kings" },
  { id: "1CH", name: "1 Chronicles" },
  { id: "2CH", name: "2 Chronicles" },
  { id: "EZR", name: "Ezra" },
  { id: "NEH", name: "Nehemiah" },
  { id: "EST", name: "Esther" },
  { id: "JOB", name: "Job" },
  { id: "PSA", name: "Psalms" },
  { id: "PRO", name: "Proverbs" },
  { id: "ECC", name: "Ecclesiastes" },
  { id: "SNG", name: "Song of Solomon" },
  { id: "ISA", name: "Isaiah" },
  { id: "JER", name: "Jeremiah" },
  { id: "LAM", name: "Lamentations" },
  { id: "EZK", name: "Ezekiel" },
  { id: "DAN", name: "Daniel" },
  { id: "HOS", name: "Hosea" },
  { id: "JOL", name: "Joel" },
  { id: "AMO", name: "Amos" },
  { id: "OBA", name: "Obadiah", oneChapter: true },
  { id: "JON", name: "Jonah" },
  { id: "MIC", name: "Micah" },
  { id: "NAM", name: "Nahum" },
  { id: "HAB", name: "Habakkuk" },
  { id: "ZEP", name: "Zephaniah" },
  { id: "HAG", name: "Haggai" },
  { id: "ZEC", name: "Zechariah" },
  { id: "MAL", name: "Malachi" },
  { id: "MAT", name: "Matthew" },
  { id: "MRK", name: "Mark" },
  { id: "LUK", name: "Luke" },
  { id: "JHN", name: "John" },
  { id: "ACT", name: "Acts" },
  { id: "ROM", name: "Romans" },
  { id: "1CO", name: "1 Corinthians" },
  { id: "2CO", name: "2 Corinthians" },
  { id: "GAL", name: "Galatians" },
  { id: "EPH", name: "Ephesians" },
  { id: "PHP", name: "Philippians" },
  { id: "COL", name: "Colossians" },
  { id: "1TH", name: "1 Thessalonians" },
  { id: "2TH", name: "2 Thessalonians" },
  { id: "1TI", name: "1 Timothy" },
  { id: "2TI", name: "2 Timothy" },
  { id: "TIT", name: "Titus" },
  { id: "PHM", name: "Philemon", oneChapter: true },
  { id: "HEB", name: "Hebrews" },
  { id: "JAS", name: "James" },
  { id: "1PE", name: "1 Peter" },
  { id: "2PE", name: "2 Peter" },
  { id: "1JN", name: "1 John" },
  { id: "2JN", name: "2 John", oneChapter: true },
  { id: "3JN", name: "3 John", oneChapter: true },
  { id: "JUD", name: "Jude", oneChapter: true },
  { id: "REV", name: "Revelation" },
] as const satisfies readonly { id: string; name: string; oneChapter?: true }[];

export type BookId = (typeof TABLE)[number]["id"];
export type BibleBook = { id: BookId; name: string; oneChapter?: true };

export const BOOKS: readonly BibleBook[] = TABLE;

export type FoundBook =
  | { kind: "ours"; book: BibleBook }
  | { kind: "extra" }
  | { kind: "unclear" }
  | { kind: "unknown" };

/** Usual short forms. The full names come from the table above. */
const SHORT_FORMS: Partial<Record<BookId, string[]>> = {
  GEN: ["gen", "ge", "gn"],
  EXO: ["exod", "exo", "ex"],
  LEV: ["lev", "le", "lv"],
  NUM: ["num", "nu", "nm", "nb"],
  DEU: ["deut", "deu", "dt"],
  JOS: ["josh", "jos", "jsh"],
  JDG: ["judg", "jdg", "jdgs", "jgs"],
  RUT: ["ru", "rth", "rut"],
  EZR: ["ezr"],
  NEH: ["neh", "ne"],
  EST: ["esth", "est", "es"],
  JOB: ["jb"],
  PSA: ["psalm", "ps", "psa", "pss", "psm"],
  PRO: ["proverb", "prov", "pro", "prv", "pr"],
  ECC: ["eccles", "eccl", "ecc", "ec", "qoheleth", "qoh"],
  SNG: ["song of songs", "song of sol", "canticle of canticles", "song", "sos", "sng", "sg", "canticles", "cant"],
  ISA: ["isa", "is"],
  JER: ["jer", "je", "jr"],
  LAM: ["lam", "la"],
  EZK: ["ezek", "eze", "ezk"],
  DAN: ["dan", "da", "dn"],
  HOS: ["hos", "ho"],
  JOL: ["jl", "jol"],
  AMO: ["am", "amo"],
  OBA: ["obad", "oba", "ob"],
  JON: ["jon", "jnh"],
  MIC: ["mic", "mi"],
  NAM: ["nah", "nam", "na"],
  HAB: ["hab", "hb"],
  ZEP: ["zeph", "zep", "zph"],
  HAG: ["hag", "hg"],
  ZEC: ["zech", "zec", "zch"],
  MAL: ["mal", "ml"],
  MAT: ["matt", "mat", "mt"],
  MRK: ["mrk", "mk", "mr"],
  LUK: ["luk", "lk"],
  JHN: ["jn", "jhn", "joh"],
  ACT: ["acts of the apostles", "act", "ac"],
  ROM: ["rom", "ro", "rm"],
  GAL: ["gal", "ga"],
  EPH: ["eph", "ephes"],
  PHP: ["phil", "php", "phl"],
  COL: ["col"],
  TIT: ["tit"],
  PHM: ["phlm", "phm", "philm", "philem"],
  HEB: ["heb"],
  JAS: ["jas", "jam", "jm"],
  JUD: ["jde"],
  REV: ["revelations", "revelation of john", "rev", "re", "rv"],
};

/** The numbered books, written once with no number. The place in `ids` is the number. */
const NUMBERED: { ids: BookId[]; forms: string[] }[] = [
  { ids: ["1SA", "2SA"], forms: ["samuel", "sam", "sa", "sm", "s"] },
  { ids: ["1KI", "2KI"], forms: ["kings", "kgs", "kin", "ki", "k"] },
  { ids: ["1CH", "2CH"], forms: ["chronicles", "chron", "chr", "ch"] },
  { ids: ["1CO", "2CO"], forms: ["corinthians", "cor", "co"] },
  { ids: ["1TH", "2TH"], forms: ["thessalonians", "thess", "thes", "th"] },
  { ids: ["1TI", "2TI"], forms: ["timothy", "tim", "ti", "tm"] },
  { ids: ["1PE", "2PE"], forms: ["peter", "pet", "pe", "pt"] },
  { ids: ["1JN", "2JN", "3JN"], forms: ["john", "jn", "jhn", "joh", "jo"] },
];

const isNumbered = (id: BookId) => NUMBERED.some(({ ids }) => ids.includes(id));

/** Every way of writing each book, in lower case. A numbered book carries its digit. */
export const BOOK_FORMS: readonly (readonly [form: string, id: BookId])[] = [
  ...BOOKS.flatMap((book) => {
    const forms = SHORT_FORMS[book.id] ?? [];
    // A numbered book's name comes from NUMBERED, so it is not listed twice.
    const all = isNumbered(book.id) ? forms : [book.name.toLowerCase(), ...forms];
    return all.map((form) => [form, book.id] as const);
  }),
  ...NUMBERED.flatMap(({ ids, forms }) =>
    ids.flatMap((id, index) => forms.map((form) => [`${index + 1} ${form}`, id] as const)),
  ),
];

const BY_FORM = new Map<string, BookId>(BOOK_FORMS);
const BY_ID = new Map(BOOKS.map((book) => [book.id, book]));

/** Forms that could be two books, so none is guessed. */
const UNCLEAR = new Set(["jud", "ju", "jo", "ma", "ph", "ez", "ha", "ze", "mc"]);
const NUMBERED_NAMES = new Set(NUMBERED.flatMap(({ forms }) => forms));

/** Books and parts of books in Catholic or Orthodox Bibles and not in the 66, known by name only. */
const EXTRA = new Set(
  [
    "tobit, tobias, tob, tb",
    "judith, jdt, jdth, jth",
    "wisdom, wisdom of solomon, wis, wisd, wisd of sol, ws",
    "sirach, sir, ecclesiasticus, ecclus, ben sira, wisdom of sirach, wisdom of ben sira",
    "baruch, bar",
    "letter of jeremiah, letter of jer, epistle of jeremiah, let jer, ep jer",
    "maccabees, macc, mac, mcc",
    "esdras, esd, esdr",
    "enoch, jubilees, jub",
    "prayer of manasseh, prayer of manasses, pr man, pr of man",
    "susanna, sus",
    "bel and the dragon, bel and dragon, bel",
    "prayer of azariah, pr azar, pr of azar, pr of azariah",
    "song of the three, song of the three young men, song of the three holy children, song of the three jews, song of three, song of thr, sg three",
    "additions to daniel, additions to esther, rest of esther, add dan, add esth, adddan, addesth",
    "greek daniel, greek esther, greek additions to daniel, greek additions to esther",
  ].flatMap((forms) => forms.split(", ")),
);

/** Words that may stand before a name: "The", then "Book of" or "Gospel of". */
const LEADING_WORDS = /^(?:the )?(?:(?:book|gospel) of |gospel according to )?/;

/** A number in front of a name. After a digit the space is optional; a word or "I" needs it. */
const NUMBER_IN_FRONT = /^(?:(1st|2nd|3rd|4th) |([1-4]) ?|(i|ii|iii|iv|first|second|third|fourth) )(.+)$/;
const NUMBER_WORDS: Record<string, string> = {
  "1st": "1",
  "2nd": "2",
  "3rd": "3",
  "4th": "4",
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
};

/** Reads a book's name: any case, spaces already single, one full stop after it allowed. */
export function findBook(written: string): FoundBook {
  const lower = written.toLowerCase();
  const form = (lower.endsWith(".") ? lower.slice(0, -1) : lower).replace(LEADING_WORDS, "");
  const [, ordinal, digit, word, rest] = NUMBER_IN_FRONT.exec(form) ?? [];
  const number = digit ?? NUMBER_WORDS[ordinal ?? word ?? ""];
  const name = rest ?? form;
  // "Ma" and "Mc" alone are not guessed, and "Ezra" alone is in the 66: the number makes these extra.
  const extraByNumber = (number && (name === "ma" || name === "mc")) || ((number === "3" || number === "4") && name === "ezra");
  if (EXTRA.has(name) || extraByNumber) return { kind: "extra" };
  const id = BY_FORM.get(number ? `${number} ${name}` : name);
  if (id) return { kind: "ours", book: bookById(id) };
  // "John" alone is the Gospel, found above; the other numbered names need their number.
  if (UNCLEAR.has(form) || (!number && NUMBERED_NAMES.has(name))) return { kind: "unclear" };
  return { kind: "unknown" };
}

export function bookById(id: BookId): BibleBook {
  const book = BY_ID.get(id);
  if (!book) throw new Error(`No book ${id}`);
  return book;
}
