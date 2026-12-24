import { listFiles, readRepoFile } from "./repo-files";

// Words the product never says to a person (AGENTS.md, Don't). Checked in what a person can
// read: JSX text and string literals of the app pages and the shared components.
const BANNED = [/\busers?\b/i, /\bgenerat(e|es|ed|ing|ion)\b/i, /\bviewers?\b/i, /\bAI art book\b/i, /\bTaglish\b/i];

// Emoji and pictographs. Product UI has none.
const EMOJI = /\p{Extended_Pictographic}/u;

function readableText(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    // Import paths are strings too, but nobody reads them.
    .replace(/^import .*$/gm, "");
  const strings = [...code.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? "",
  );
  const jsxText = [...code.matchAll(/>([^<>{}]+)</g)].map((match) => match[1] ?? "");
  return [...strings, ...jsxText].map((text) => text.trim()).filter(Boolean);
}

describe("product copy", () => {
  const pages = listFiles(/^(apps\/[^/]+\/src\/app|packages\/ui\/components)\/.+\.tsx$/).filter(
    (file) => !file.endsWith(".test.tsx"),
  );

  it("finds the pages and components", () => {
    expect(pages).toEqual(expect.arrayContaining(["apps/creator/src/app/page.tsx", "apps/creator/src/app/layout.tsx"]));
  });

  it("the check sees JSX text and sentences in strings", () => {
    const seen = readableText(`const a = "Welcome back, user"; export const P = () => <p>Generate a story</p>;`);

    expect(seen).toEqual(expect.arrayContaining(["Welcome back, user", "Generate a story"]));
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
