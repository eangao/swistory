import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = fileURLToPath(new URL("..", import.meta.url));

// Never walked: installed or built output, agent tooling, and the docs (which quote old names).
const SKIPPED = new Set([
  "node_modules",
  ".next",
  ".turbo",
  ".trigger",
  ".git",
  ".claude",
  ".superpowers",
  ".worktrees",
  "coverage",
  "docs",
]);

function walk(folder: string, found: string[]) {
  for (const name of readdirSync(folder)) {
    if (SKIPPED.has(name)) continue;
    const path = join(folder, name);
    if (statSync(path).isDirectory()) walk(path, found);
    else found.push(relative(repoRoot, path).split(sep).join("/"));
  }
}

let everyFile: string[] | undefined;

/** Every file in the repo, as a path from the root with forward slashes. */
export function allFiles(): string[] {
  if (!everyFile) {
    everyFile = [];
    walk(repoRoot, everyFile);
    everyFile.sort();
  }
  return everyFile;
}

/** The files whose path matches the pattern. */
export function listFiles(pattern: RegExp): string[] {
  return allFiles().filter((file) => pattern.test(file));
}

/** A file's text with LF line ends, so a Windows checkout (CRLF) reads the same as ci. */
export function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), "utf8").replace(/\r\n/g, "\n");
}

/** Every package.json of the root and the workspaces. */
export function manifests(): string[] {
  return listFiles(/(^|\/)package\.json$/);
}

/** Source the apps and packages ship: .ts and .tsx, without tests. */
export function sourceFiles(): string[] {
  return listFiles(/^(apps|packages)\/.+\.tsx?$/).filter((file) => !/\.test\.tsx?$/.test(file));
}
