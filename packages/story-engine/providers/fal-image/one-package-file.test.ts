import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const IMPORTS_PACKAGE = /(?:from|import|require)\s*\(?\s*["']@fal-ai\/client/;

function typescriptFiles(folder: string): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : typescriptFiles(path);
    return entry.name.endsWith(".ts") ? [path] : [];
  });
}

it("one file imports the package, so nothing else depends on the vendor", () => {
  const importers = typescriptFiles("")
    .filter((file) => IMPORTS_PACKAGE.test(readFileSync(join(root, file), "utf8")))
    .map((file) => file.split(sep).join("/"));

  expect(importers).toEqual(["providers/fal-image/client.ts"]);
});
