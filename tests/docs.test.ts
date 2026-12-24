import { existsSync } from "node:fs";
import { join } from "node:path";
import { listFiles, readRepoFile, repoRoot } from "./repo-files";

const contextFiles = listFiles(/(^|\/)AGENTS\.md$/);
const readmes = listFiles(/(^|\/)README\.md$/);

describe("the context files", () => {
  it("cover the root and every workspace with code", () => {
    expect(contextFiles).toEqual([
      "AGENTS.md",
      "apps/creator/AGENTS.md",
      "packages/config/AGENTS.md",
      "packages/shared/AGENTS.md",
      "packages/story-engine/AGENTS.md",
      "packages/ui/AGENTS.md",
    ]);
  });

  it("each has a CLAUDE.md beside it that imports it", () => {
    for (const file of contextFiles) {
      const claude = file.replace(/AGENTS\.md$/, "CLAUDE.md");
      expect(readRepoFile(claude), claude).toContain("@AGENTS.md");
    }
  });

  // What went with the old direction. A context file that still names one sends a session the
  // wrong way.
  it.each([
    /\bClerk\b/i,
    /\bUpstash\b/i,
    /\bQStash\b/i,
    /\bImagen\b/i,
    /\bVertex\b/i,
    /\bRadix\b/i,
    /Phase 1[A-Z]?\b/,
    /app\.swistory\.com/,
    /\bBYOK\b/,
    /Imagine it/,
  ])("none describes the old direction: %s", (old) => {
    expect([...contextFiles, ...readmes].filter((file) => old.test(readRepoFile(file)))).toEqual([]);
  });

  it("every path a context file names exists", () => {
    const missing: string[] = [];
    for (const file of contextFiles) {
      const folder = file.replace(/AGENTS\.md$/, "");
      for (const [, path] of readRepoFile(file).matchAll(/`((?:apps|packages|docs|tests|\.github)\/[\w./@-]+)`/g)) {
        // An env file is named so a person can create it; it is never committed.
        if (path && !path.endsWith(".env.local") && !existsSync(join(repoRoot, path))) missing.push(`${file}: ${path}`);
      }
      for (const [, path] of readRepoFile(file).matchAll(/\]\(((?!https?:)[\w./-]+)\)/g)) {
        if (path && !existsSync(join(repoRoot, folder, path))) missing.push(`${file}: ${path}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("the root file sends a session to the direction and the roadmap", () => {
    const root = readRepoFile("AGENTS.md");
    expect(root).toContain("docs/superpowers/specs/2026-12-24-new-direction-design.md");
    expect(root).toContain("docs/superpowers/roadmap.md");
  });

  it("the old deferral list is gone from the root", () => {
    expect(existsSync(join(repoRoot, "DEFERRED.md"))).toBe(false);
  });

  // The archive stays on the engineer's computer (the roadmap, stage 2), so no file may point at it
  // as if a clone had it.
  it("the root file does not send a session to the local archive", () => {
    const root = readRepoFile("AGENTS.md");
    // Not as a path: a clone has no such folder, and the guard above would look for it.
    expect(root).not.toContain("docs/archive");
    expect(root).toContain("The old planning files stay on the engineer's computer");
  });

  it("the root file gives the two stages of every item", () => {
    const root = readRepoFile("AGENTS.md");
    expect(root).toContain("## The two stages of every item");
    expect(root).toMatch(/cloud session[^.]*does not open a PR/);
    expect(root).toMatch(/terminal session[^.]*opens the PR/);
    expect(root).not.toContain("pushes its branch and opens the PR");
  });

  it("says which root files an item that adds a workspace may change", () => {
    const root = readRepoFile("AGENTS.md");
    for (const file of ["vitest.config.mts", "packages/config/eslint/index.js", "tests/vendors.test.ts", "tests/docs.test.ts"]) {
      expect(root, file).toContain(`\`${file}\``);
    }
    expect(root).toContain("apps/creator/.env.local");
  });
});
