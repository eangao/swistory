import type { Translation } from "../../contract";
import { BOOKS, type BookId } from "../books";
import { readUsfm } from "./read-usfm";
import { readZip } from "./read-zip";

// The files checked for the design. eBible.org rebuilds its downloads, so a new one will not match.
export const SOURCES: Record<Translation, { zip: string; sha256: string }> = {
  web: { zip: "engwebp_usfm.zip", sha256: "0f08bed55ed9806c0f49390f824f5b6a05ce9b3de9546c39a190e7fd406b4a10" },
  kjv: { zip: "eng-kjv2006_usfm.zip", sha256: "78f16ccdd16a03866285e103a0bb147480efaab6466d345e6de26a6cf0486d92" },
};

const TRANSLATIONS: Translation[] = ["web", "kjv"];
// The preface and the glossary of the World English Bible are not Bible text.
const NOT_BOOKS = new Set(["FRT", "GLO"]);

type Books = Map<BookId, string[][]>;

function readBooks(zip: Uint8Array, translation: Translation): Books {
  const found = new Map<string, string[][]>();
  for (const [name, bytes] of readZip(zip)) {
    if (!name.endsWith(".usfm")) continue;
    const usfm = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (NOT_BOOKS.has(/\\id (\S+)/.exec(usfm)?.[1] ?? "")) continue;
    const { id, chapters } = readUsfm(usfm);
    if (found.has(id)) throw new Error(`${translation}: ${id} twice`);
    found.set(id, chapters);
  }
  const missing = BOOKS.filter((book) => !found.has(book.id));
  if (missing.length || found.size !== BOOKS.length) {
    throw new Error(`${translation}: not the 66 books (${found.size} found)`);
  }
  return new Map(BOOKS.map((book) => [book.id, found.get(book.id)!]));
}

/** Verse counts per chapter, and the verses that have a number in one Bible and no words in the other. */
function countVerses(texts: Record<Translation, Books>): string {
  const chapters: string[] = [];
  const absent: Record<Translation, Partial<Record<BookId, Record<number, number[]>>>> = { web: {}, kjv: {} };
  for (const { id } of BOOKS) {
    const both = TRANSLATIONS.map((translation) => texts[translation].get(id)!);
    const counts = Array.from({ length: Math.max(...both.map((book) => book.length)) }, (_, c) =>
      Math.max(...both.map((book) => book[c]?.length ?? 0)),
    );
    chapters.push(`    "${id}": ${JSON.stringify(counts)}`);
    counts.forEach((count, c) => {
      for (const translation of TRANSLATIONS) {
        for (let verse = 1; verse <= count; verse++) {
          if (texts[translation].get(id)![c]?.[verse - 1]) continue;
          ((absent[translation][id] ??= {})[c + 1] ??= []).push(verse);
        }
      }
    });
  }
  const lines = TRANSLATIONS.map((t) => `    "${t}": ${JSON.stringify(absent[t])}`);
  return `{\n  "chapters": {\n${chapters.join(",\n")}\n  },\n  "absent": {\n${lines.join(",\n")}\n  }\n}\n`;
}

/** One literal import per file: each bundler reads a template path differently. */
function loadModule(): string {
  const tables = TRANSLATIONS.map((translation) => {
    const entries = BOOKS.map(({ id }) => {
      const key = /^\d/.test(id) ? `"${id}"` : id;
      return `    ${key}: () => import("./${translation}/${id}.json"),\n`;
    });
    return `  ${translation}: {\n${entries.join("")}  },\n`;
  });
  return [
    "// Written by make/write-text.ts. Do not edit.",
    'import type { Translation } from "../../contract";',
    'import type { BookId } from "../books";',
    "",
    "type Load = () => Promise<{ default: string[][] }>;",
    "",
    `export const loadBook: Record<Translation, Record<BookId, Load>> = {\n${tables.join("")}};`,
    "",
  ].join("\n");
}

/** Every file of text/, by its path there. Bytes in, contents out: nothing here touches the disk. */
export function makeText(zips: Record<Translation, Uint8Array>): Map<string, string> {
  const texts = { web: readBooks(zips.web, "web"), kjv: readBooks(zips.kjv, "kjv") };
  const files = new Map<string, string>();
  for (const translation of TRANSLATIONS) {
    for (const [id, chapters] of texts[translation]) {
      // One verse on a line, so that a later change reads well in a diff.
      files.set(`${translation}/${id}.json`, `${JSON.stringify(chapters, null, 1)}\n`);
    }
  }
  files.set("verse-counts.json", countVerses(texts));
  files.set("load.ts", loadModule());
  return files;
}
