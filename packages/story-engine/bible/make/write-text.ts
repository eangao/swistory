// Writes bible/text/ from the two committed zips. From the repo root:
//   npx tsx packages/story-engine/bible/make/write-text.ts
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { makeText, SOURCES } from "./make-text";

function readSource({ zip, sha256 }: { zip: string; sha256: string }): Uint8Array {
  const bytes = readFileSync(new URL(`../source/${zip}`, import.meta.url));
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
    throw new Error(`${zip} is not the file the design checked`);
  }
  return bytes;
}

const files = makeText({ web: readSource(SOURCES.web), kjv: readSource(SOURCES.kjv) });
for (const [path, content] of files) {
  const file = new URL(`../text/${path}`, import.meta.url);
  mkdirSync(new URL(".", file), { recursive: true });
  writeFileSync(file, content);
}
console.log(`Wrote ${files.size} files to bible/text/.`);
