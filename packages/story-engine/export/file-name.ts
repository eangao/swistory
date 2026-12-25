const MOST_CHARACTERS = 80;
const MOST_BYTES = 150;

/** Names Windows keeps for its devices, with or without something after a dot. */
const DEVICE_NAME = /^(con|aux|nul|prn|com[1-9]|lpt[1-9]) *(\.|$)/i;

const encoder = new TextEncoder();

/** The title, cut at the end of a word when it is too long for a file name. */
function shorten(title: string): string {
  let kept = "";
  let characters = 0;
  let bytes = 0;
  // By code point, so no character is cut in half.
  for (const character of title) {
    characters += 1;
    bytes += encoder.encode(character).length;
    if (characters > MOST_CHARACTERS || bytes > MOST_BYTES) {
      const space = character === " " ? kept.length : kept.lastIndexOf(" ");
      return space > 0 ? kept.slice(0, space) : kept;
    }
    kept += character;
  }
  return kept;
}

/** The name a download is saved under. It keeps every letter of the title, also ones our fonts do not have. */
export function downloadName(title: string, part: string | null, extension: "pdf" | "png"): string {
  const clean = title
    .normalize("NFC")
    // White space first: a tab or a new line is also a control character, and must not glue two words.
    .replace(/\s+/g, " ")
    // What Windows, Android, or iOS refuse, control and format characters, and halves of an emoji.
    .replace(/[<>:"/\\|?*]|\p{C}/gu, "")
    .replace(/ {2,}/g, " ")
    .replace(/^[. ]+/, "");
  const short = shorten(clean).replace(/[. ]+$/, "");
  const name = !short || DEVICE_NAME.test(short) ? "Story book" : short;
  return `${part ? `${name} - ${part}` : name}.${extension}`;
}
