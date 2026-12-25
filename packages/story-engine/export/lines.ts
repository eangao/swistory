// We break lines ourselves, at spaces only, so the PDF and the cover title draw exactly the lines they measured.

export type Measure = (text: string) => number;

/** A word cut into pieces that each fit, at least one letter to a piece. A letter keeps its marks. */
function cutWord(word: string, width: number, measure: Measure): string[] {
  const pieces: string[] = [];
  let piece = "";
  for (const letter of word.match(/\P{M}\p{M}*|\p{M}+/gu) ?? []) {
    if (piece && measure(piece + letter) > width) {
      pieces.push(piece);
      piece = "";
    }
    piece += letter;
  }
  pieces.push(piece);
  return pieces;
}

/** The lines of a text in this width. A blank line is "". `brokeWord` says that a word did not fit a line. */
export function breakLines(text: string, width: number, measure: Measure): { lines: string[]; brokeWord: boolean } {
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

/** As many lines as `breakLines` gives, but evened out, so one short word is not left alone. */
export function evenLines(text: string, width: number, measure: Measure): string[] {
  const plain = breakLines(text, width, measure);
  if (plain.brokeWord) return plain.lines;

  // Bisect for the narrowest width that needs no more lines and breaks no word.
  let even = plain.lines;
  let tooNarrow = 0;
  let wideEnough = width;
  for (let step = 0; step < 30; step += 1) {
    const middle = (tooNarrow + wideEnough) / 2;
    const tried = breakLines(text, middle, measure);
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
  const sizeAt = (step: number) => start * 0.96 ** step;

  for (let step = 0; sizeAt(step) >= readable; step += 1) {
    const size = sizeAt(step);
    const { fits, brokeWord, result } = layOut(size);
    if (fits && !brokeWord) return { size, result };
  }
  for (let step = 0; ; step += 1) {
    const size = sizeAt(step);
    const { fits, result } = layOut(size);
    if (fits) return { size, result };
  }
}
