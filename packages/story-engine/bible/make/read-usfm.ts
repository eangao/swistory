// Reads one USFM book. A mark it does not know is an error, so that a new source cannot slip through.

// Footnotes and cross references go whole, with everything inside them.
const NOTES = /\\(f|x) [\s\S]*?\\\1\*/g;
// Marks round words that stay: word data, Jesus speaking, added words, the divine name, and the like.
const CHARACTER = "\\\\\\+?(?:w|wj|add|nd|tl|qs|bk)";
const WORD_DATA = /\|[^\\|]*(?=\\\+?w\*)/g;
const CLOSING = new RegExp(`${CHARACTER}\\*`, "g");
const OPENING = new RegExp(`${CHARACTER}(?: |$)`, "g");

const HEADER = new Set(["id", "ide", "h", "toc1", "toc2", "toc3", "mt1", "mt2", "mt3"]);
// Psalm titles, headings and speakers: the whole line goes.
const DROPPED = new Set(["d", "s1", "sp", "ms1", "cl", "qa"]);
const PARAGRAPH = new Set(["p", "m", "mi", "nb", "pi1", "li1", "q1", "q2", "b"]);

export function readUsfm(usfm: string): { id: string; chapters: string[][] } {
  const id = /\\id (\S+)/.exec(usfm)?.[1];
  if (!id) throw new Error("no \\id line");

  const chapters: string[][][] = [];
  const place = () => {
    const chapter = chapters.at(-1);
    if (!chapter) return id;
    return chapter.length ? `${id} ${chapters.length}:${chapter.length}` : `${id} ${chapters.length}`;
  };
  const fail = (what: string): never => {
    throw new Error(`${what}, at ${place()}`);
  };

  /** Adds the words of one line to the verse being read. */
  function add(text: string) {
    const words = text.replace(WORD_DATA, "").replace(CLOSING, "").replace(OPENING, "").replace(/[¶[\]]/g, "");
    const mark = /\\[^ \\]*|\|/.exec(words)?.[0];
    if (mark) fail(`unknown mark ${mark}`);
    // Not \s: that would also take the no-break space between two closing quotes.
    if (!/[^ \t\r]/.test(words)) return;
    const verse = chapters.at(-1)?.at(-1) ?? fail("words before the first verse");
    verse.push(words);
  }

  for (const line of usfm.replace(/^\uFEFF/, "").replace(NOTES, "").split("\n")) {
    const marked = /^\\([a-z]+\d*)(?=[ \t\r]|$)[ \t]*([^\n]*?)[ \t\r]*$/.exec(line);
    if (!marked) {
      if (!/[^ \t\r]/.test(line)) continue;
      const mark = /^\\[^ \t\r]*/.exec(line)?.[0];
      fail(mark ? `unknown mark ${mark}` : "a line with no mark");
      continue;
    }
    const name = marked[1]!;
    const rest = marked[2]!;

    if (name === "c") {
      if (rest !== String(chapters.length + 1)) fail(`chapter ${rest} out of order`);
      chapters.push([]);
    } else if (name === "v") {
      const [, number, text] = /^(\S*) *(.*)$/.exec(rest)!;
      const chapter = chapters.at(-1) ?? fail("a verse before the first chapter");
      if (number !== String(chapter.length + 1)) fail(`verse ${number} out of order`);
      chapter.push([]);
      add(text!);
    } else if (PARAGRAPH.has(name)) {
      add(rest);
    } else if (DROPPED.has(name)) {
      if (/\\v /.test(rest)) fail(`a verse on a \\${name} line`);
    } else if (!HEADER.has(name) || chapters.length) {
      fail(`unknown or misplaced mark \\${name}`);
    }
  }

  return {
    id,
    chapters: chapters.map((chapter) =>
      chapter.map((lines) =>
        lines
          .join(" ")
          .replace(/[ \t\r]+/g, " ")
          .replace(/^ | $/g, ""),
      ),
    ),
  };
}
