export const wordSet = (list: string) => new Set(list.split(/\s+/));

/** The words of a text, small and without accents. An apostrophe stays: "Jesus' friend" is not Jesus. */
export const wordsIn = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("’", "'")
    .split(/[^\p{L}\p{N}']+/u)
    .filter(Boolean);
