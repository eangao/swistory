import { listFiles, readRepoFile } from "./repo-files";

// Words the product never says to a person (AGENTS.md, Don't). Checked in what a person can
// read: JSX text and string literals of the app pages and the shared components.
const BANNED = [/\busers?\b/i, /\bgenerat(e|es|ed|ing|ion)\b/i, /\bviewers?\b/i, /\bAI art book\b/i, /\bTaglish\b/i];

// Emoji. Product UI has none. Marks such as the copyright sign are not emoji.
const EMOJI = /\p{Emoji_Presentation}/u;

/** What a person could read in a source file: sentences and labels in strings, and JSX text. */
function readableText(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    // Import paths are strings too, but nobody reads them.
    .replace(/^import .*$/gm, "");
  const strings = [...code.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g)]
    .map((match) => (match[1] ?? match[2] ?? match[3] ?? "").trim())
    // A sentence, or a one word label. Not a key, a header name, or a class.
    .filter((text) => /\s/.test(text) || /^[A-Z][a-z]+$/.test(text));
  const jsxText = [...code.matchAll(/>([^<>{}]+)</g)]
    .map((match) => (match[1] ?? "").trim())
    // Code between an arrow and the next tag looks like JSX text to the pattern; text has no = or ;.
    .filter((text) => text && !/[=;]/.test(text));
  return [...strings, ...jsxText];
}

describe("product copy", () => {
  // Everything the apps and the shared components ship, wherever an item puts it.
  const pages = listFiles(/^(apps\/[^/]+\/src|packages\/ui|packages\/shared\/lib\/email)\/.+\.tsx$/).filter(
    (file) => !file.endsWith(".test.tsx"),
  );

  it("finds the pages and components", () => {
    expect(pages).toEqual(
      expect.arrayContaining([
        "apps/creator/src/app/page.tsx",
        "apps/creator/src/app/layout.tsx",
        "packages/ui/components/button.tsx",
      ]),
    );
  });

  it("the check sees JSX text, sentences, and labels", () => {
    const seen = readableText(
      `const a = "Welcome back, user"; const b = 'Viewer'; export const P = () => <p>Generate a story</p>;`,
    );

    expect(seen).toEqual(expect.arrayContaining(["Welcome back, user", "Viewer", "Generate a story"]));
  });

  it("the check leaves code alone", () => {
    const seen = readableText(
      `const mine = list.filter((b) => b.owner === user.id); const h = "user-agent"; return <main className="x">Hi</main>;`,
    );

    expect(seen).toEqual(["Hi"]);
  });

  it("a copyright sign is not an emoji", () => {
    expect(EMOJI.test("© swiStories ™")).toBe(false);
    expect(EMOJI.test("Well done \u{1F389}")).toBe(true);
  });

  it("never says a banned word", () => {
    const found = pages.flatMap((file) =>
      readableText(readRepoFile(file))
        .filter((text) => BANNED.some((word) => word.test(text)))
        .map((text) => `${file}: ${text}`),
    );

    expect(found).toEqual([]);
  });

  it("has no emoji", () => {
    expect(pages.filter((file) => EMOJI.test(readRepoFile(file)))).toEqual([]);
  });
});
