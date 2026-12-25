import { LETTER_RANGES } from "./fonts/font-files";

function inFonts(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  return LETTER_RANGES.some(([from, to]) => code >= from && code <= to);
}

/** More marks than this on one letter pile up, over the line above and off the sheet. */
const MOST_MARKS = 2;

/** A letter and the marks after it, as far as the fonts have them. A mark goes when its letter does. */
function drawableLetter(letterAndMarks: string): string {
  const [letter = "", ...marks] = letterAndMarks;
  if (letter === "\n") return letter;
  if (/\s/.test(letter)) return inFonts(letter) ? letter : " ";
  if (/\p{M}/u.test(letter) || !inFonts(letter)) return "";
  return letter + marks.filter(inFonts).slice(0, MOST_MARKS).join("");
}

/** What the fonts can draw of a text. Typed line breaks stay, as "\n". */
export function drawableText(text: string): string {
  const typed = text
    // A Mac can type "ñ" as an "n" and then its mark: join them, or the mark is lost.
    .normalize("NFC")
    .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, "\n")
    .replace(/[\u2010\u2011]/g, "-")
    // The slash of a fraction, and the one of a sum: the first leans so far that it can leave the margin.
    .replace(/[\u2044\u2215]/g, "/")
    // Invisible format characters: zero-width space and joiner, soft hyphen, direction marks.
    .replace(/\p{Cf}/gu, "");

  const drawn = typed.replace(/\P{M}\p{M}*|\p{M}+/gu, drawableLetter);

  return drawn
    .replace(/ {2,}/g, " ")
    // A line of only white space is blank, also one of spaces that never break, which the fonts have.
    .replace(/^[^\S\n]+$/gm, "")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The same on one line, for a title or a heading. */
export function drawableLine(text: string): string {
  return drawableText(text).replace(/\n+/g, " ");
}
