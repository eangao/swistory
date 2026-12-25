import { LETTER_RANGES } from "./fonts/font-files";

function inFonts(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  return LETTER_RANGES.some(([from, to]) => code >= from && code <= to);
}

/** What the fonts can draw of a text. Typed line breaks stay, as "\n". */
export function drawableText(text: string): string {
  const typed = text
    // A Mac can type "ñ" as an "n" and then its mark: join them, or the mark is lost.
    .normalize("NFC")
    .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, "\n")
    .replace(/[\u2010\u2011]/g, "-")
    // Invisible format characters: zero-width space and joiner, soft hyphen, direction marks.
    .replace(/\p{Cf}/gu, "");

  const drawn = Array.from(typed, (character) => {
    if (character === "\n" || inFonts(character)) return character;
    return /\s/.test(character) ? " " : "";
  }).join("");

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
