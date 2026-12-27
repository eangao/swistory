const DOTS = "...";

/** The start of a text on one line, at most `max` characters long, with dots only when something was cut. */
export function firstWords(text: string, max: number): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= max) return line;
  const room = max - DOTS.length;
  // One past the room, so a word that ends right at it is kept whole.
  const space = line.slice(0, room + 1).lastIndexOf(" ");
  // A single long word is cut inside it, but never between the two halves of one character.
  const kept = space > 0 ? line.slice(0, space) : line.slice(0, room).replace(/[\uD800-\uDBFF]$/, "");
  return kept + DOTS;
}
