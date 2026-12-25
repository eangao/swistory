import { allFiles, listFiles, readRepoFile } from "./repo-files";

const THEME = "packages/ui/styles/theme.css";

// A colour written out: #rgb, #rgba, #rrggbb, #rrggbbaa, or a colour function.
const COLOUR_LITERAL = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?|oklch|oklab)\(/i;

// SwiVerse's dark, purple, and pink. swiStories never uses them.
const SWIVERSE = /#(?:0a0a12|7c5cfc|ec4899)\b/i;

// Comments may name an issue ("#123") or explain a value; only code is checked.
const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("colours", () => {
  it("Tailwind's own palette is switched off, so only the swi colours exist", () => {
    // Without this, bg-red-500 or text-white would work and no guard could see them.
    expect(readRepoFile(THEME)).toMatch(/@theme inline \{[^}]*--color-\*: initial;/);
  });

  it("a comment naming an issue is not a colour", () => {
    expect(COLOUR_LITERAL.test(withoutComments("// see PR #123\nconst a = 1; /* #bed */"))).toBe(false);
    expect(COLOUR_LITERAL.test(withoutComments('const a = "#bed";'))).toBe(true);
  });

  it("the theme file is where colours are written", () => {
    expect(COLOUR_LITERAL.test(readRepoFile(THEME))).toBe(true);
  });

  it("no colour is written outside the theme file", () => {
    const styled = listFiles(/^(apps|packages)\/.+\.(tsx?|css)$/).filter(
      (file) => file !== THEME && !/\.test\.tsx?$/.test(file),
    );
    expect(styled.length).toBeGreaterThan(5);
    expect(styled.filter((file) => COLOUR_LITERAL.test(withoutComments(readRepoFile(file))))).toEqual([]);
  });

  it("no SwiVerse colour is anywhere", () => {
    // The context files name the three colours to forbid them; this file names them to find them.
    const text = allFiles().filter(
      (file) =>
        /\.(tsx?|css|mjs|mts|js|json|md|ya?ml)$/.test(file) &&
        !/(^|\/)(AGENTS|README)\.md$/.test(file) &&
        file !== "tests/colours.test.ts" &&
        file !== "package-lock.json",
    );
    expect(text.filter((file) => SWIVERSE.test(readRepoFile(file)))).toEqual([]);
  });
});
