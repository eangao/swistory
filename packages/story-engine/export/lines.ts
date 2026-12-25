// We break lines ourselves, at spaces only, so the PDF and the cover title draw exactly the lines they measured.

export type Measure = (text: string) => number;

/**
 * A word cut into pieces that each fit, at least one letter to a piece. A letter keeps its marks.
 * Measuring a piece again for every letter added to it takes seconds for a page that is one long word. So the
 * widths of single letters say about where the cut is, and the piece itself is measured only around there.
 */
function cutWord(word: string, width: number, measure: Measure): string[] {
  const letters = word.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];
  const widths = new Map(letters.map((letter) => [letter, 0]));
  for (const letter of widths.keys()) widths.set(letter, measure(letter));

  const pieces: string[] = [];
  for (let from = 0; from < letters.length; ) {
    const pieceTo = (end: number) => letters.slice(from, end).join("");
    let to = from;
    for (let sum = 0; to < letters.length && sum <= width; to += 1) sum += widths.get(letters[to]!)!;
    // Letters next to each other can stand closer or wider than alone.
    while (to > from + 1 && measure(pieceTo(to)) > width) to -= 1;
    while (to < letters.length && measure(pieceTo(to + 1)) <= width) to += 1;
    pieces.push(pieceTo(to));
    from = to;
  }
  return pieces;
}

/**
 * Words joined by a space that never breaks stay joined when they fit a line together. Pasted text can have such
 * a space between all its words: joined words too wide for a line get plain spaces, so that no word is cut for them.
 */
function partWideJoins(text: string, width: number, measure: Measure): string {
  return text.replace(/[^ \n]+/g, (joined) =>
    joined.includes("\u00A0") && measure(joined) > width ? joined.replaceAll("\u00A0", " ") : joined,
  );
}

type Lines = { lines: string[]; brokeWord: boolean };

/** Puts as many words on each line as fit, joined words as one. */
function fillLines(text: string, width: number, measure: Measure): Lines {
  const lines: string[] = [];
  let brokeWord = false;
  if (!text) return { lines, brokeWord };

  for (const typed of text.split("\n")) {
    let line = "";
    for (const word of typed.split(" ").filter(Boolean)) {
      const longer = line ? `${line} ${word}` : word;
      if (measure(longer) <= width) {
        line = longer;
        continue;
      }
      if (line) lines.push(line);
      if (measure(word) <= width) {
        line = word;
        continue;
      }
      const pieces = cutWord(word, width, measure);
      line = pieces.pop() ?? "";
      lines.push(...pieces);
      brokeWord = true;
    }
    lines.push(line);
  }
  return { lines, brokeWord };
}

/** The lines of a text in this width. A blank line is "". `brokeWord` says that a word did not fit a line. */
export function breakLines(text: string, width: number, measure: Measure): Lines {
  return fillLines(partWideJoins(text, width, measure), width, measure);
}

/** As many lines as `breakLines` gives, but evened out, so one short word is not left alone. */
export function evenLines(text: string, width: number, measure: Measure): string[] {
  // Joins are parted for the full width only: a narrower try must not part words that fit a line together.
  const parted = partWideJoins(text, width, measure);
  const plain = fillLines(parted, width, measure);
  if (plain.brokeWord) return plain.lines;

  // Bisect for the narrowest width that needs no more lines and breaks no word.
  let even = plain.lines;
  let tooNarrow = 0;
  let wideEnough = width;
  for (let step = 0; step < 30; step += 1) {
    const middle = (tooNarrow + wideEnough) / 2;
    const tried = fillLines(parted, middle, measure);
    if (!tried.brokeWord && tried.lines.length === plain.lines.length) {
      even = tried.lines;
      wideEnough = middle;
    } else {
      tooNarrow = middle;
    }
  }
  return even;
}

/**
 * The largest size, from `start` down in steps of 4%, that fits. Down to `readable` a size that keeps every word
 * whole wins; after that the first that fits, broken words and all. There is no floor: the largest text must fit.
 */
export function firstThatFits<T>(
  start: number,
  layOut: (size: number) => { fits: boolean; brokeWord: boolean; result: T },
  readable: number,
): { size: number; result: T } {
  let withBrokenWord: { size: number; result: T } | null = null;

  for (let step = 0; ; step += 1) {
    const size = start * 0.96 ** step;
    if (withBrokenWord && size < readable) return withBrokenWord;
    const { fits, brokeWord, result } = layOut(size);
    if (!fits) continue;
    if (!brokeWord || size < readable) return { size, result };
    withBrokenWord ??= { size, result };
  }
}
