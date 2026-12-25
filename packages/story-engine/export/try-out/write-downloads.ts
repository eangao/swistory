// Writes every download of the sample book into a folder, to open and look at. From the repo root:
//   npx tsx packages/story-engine/export/try-out/write-downloads.ts <folder>
// Nothing it writes is committed.
import { mkdir, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { longestPage, sampleBook } from "../../sample/book";
import { makeBookPdf, type Download } from "../book-pdf";
import { makeCoverPicture, makePagePicture } from "../book-pictures";
import { downloadName } from "../file-name";
import { bookWith, characterBook, sampleFiles } from "../testing/books";

/** Every download there is, and a few to judge the layout by. Gives the paths it wrote. */
export async function writeDownloads(folder: string): Promise<string[]> {
  await mkdir(folder, { recursive: true });
  const files = sampleFiles();
  const paths: string[] = [];
  const write = async ({ bytes, fileName }: Download, name = fileName) => {
    const path = join(folder, name);
    await writeFile(path, bytes);
    paths.push(path);
  };

  await write(await makeBookPdf(sampleBook, files));
  for (const withTitle of [true, false]) await write(await makeCoverPicture(sampleBook, files, { withTitle }));
  for (const { pageNumber } of sampleBook.pages) await write(await makePagePicture(sampleBook, files, pageNumber));

  for (const titlePosition of ["top", "bottom"] as const) {
    const book = bookWith({ cover: { ...sampleBook.cover, titlePosition } });
    const name = downloadName(book.title, `cover, title at the ${titlePosition}`, "png");
    await write(await makeCoverPicture(book, files, { withTitle: true }), name);
  }

  // The most words a page can hold, on the first page.
  const [first, ...others] = sampleBook.pages;
  const longest = bookWith({ ageBand: "9-12", pages: [{ ...first!, text: longestPage.text }, ...others] });
  await write(await makeBookPdf(longest, files), downloadName(longest.title, "longest page", "pdf"));
  await write(await makeBookPdf(characterBook(), files));
  return paths;
}

async function run(folder: string | undefined) {
  if (!folder) {
    console.error("Say which folder to write into:");
    console.error("  npx tsx packages/story-engine/export/try-out/write-downloads.ts <folder>");
    process.exitCode = 1;
    return;
  }
  for (const path of await writeDownloads(resolve(folder))) {
    console.log(`${String((await stat(path)).size).padStart(9)} bytes  ${path}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run(process.argv[2]);
