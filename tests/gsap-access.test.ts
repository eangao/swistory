import { readRepoFile, sourceFiles } from "./repo-files";

// GSAP is for Read mode. Everything reaches it through one wrapper, which also answers whether
// the reader asked for reduced motion.
describe("gsap access", () => {
  it("gsap is imported only by the wrapper", () => {
    const importers = sourceFiles().filter((file) => /from\s+["']gsap(\/[^"']*)?["']/.test(readRepoFile(file)));

    expect(importers).toEqual(["packages/ui/lib/gsap.ts"]);
  });
});
