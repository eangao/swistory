import { readRepoFile, sourceFiles } from "./repo-files";

// Env values are read in one place, so a missing one is named the same way everywhere and a
// build never reads one by accident.
const ALLOWED = [
  /^packages\/shared\/lib\/env\//,
  // Config files run outside the app, before there is an env module to ask.
  /(^|\/)[\w.-]+\.config\.(ts|mts|mjs)$/,
];

describe("env access", () => {
  it("process.env is read only in the env module and config files", () => {
    const readers = sourceFiles().filter(
      (file) => !ALLOWED.some((allowed) => allowed.test(file)) && /\bprocess\.env\b/.test(readRepoFile(file)),
    );
    expect(readers).toEqual([]);
  });
});
