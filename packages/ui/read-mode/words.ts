import type { ReadNarration } from "./read-book";

// A page's words, and which of them the voice is on.

export type Piece = { text: string; /** Its place among the words, or null for the space between. */ word: number | null };

/** The text as written, cut at its spaces. Joining every piece gives the text back. */
export function toPieces(text: string): Piece[] {
  let words = 0;
  return text
    .split(/(\s+)/)
    .filter((piece) => piece !== "")
    .map((piece) => ({ text: piece, word: /^\s/.test(piece) ? null : words++ }));
}

export type WordStart = { word: number; startMs: number };

/** A dash or another mark that stands alone has no letter or number: a voice may not speak it. */
const isSpoken = ({ text }: { text: string }) => /[\p{L}\p{N}]/u.test(text);

/** Which word on the page starts when. Null when the voice's words do not match the page's. */
export function matchWords(text: string, spoken: ReadNarration["words"]): WordStart[] | null {
  let written = toPieces(text).filter((piece): piece is Piece & { word: number } => piece.word !== null);
  let timed = spoken;
  if (written.length !== timed.length) {
    written = written.filter(isSpoken);
    timed = timed.filter(isSpoken);
    if (written.length !== timed.length || written.length === 0) return null;
  }
  return written.map(({ word }, index) => ({ word, startMs: timed[index]!.startMs }));
}

/** The word lit at this moment: the last one that has started. Null before the first. */
export function litWordAt(starts: WordStart[], ms: number): number | null {
  let lit: number | null = null;
  for (const start of starts) {
    if (start.startMs > ms) break;
    lit = start.word;
  }
  return lit;
}
