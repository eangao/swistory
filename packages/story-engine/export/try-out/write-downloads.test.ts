import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { longestPage } from "../../sample/book";
import { readPdf, wordsOf } from "../testing/read-pdf";
import { writeDownloads } from "./write-downloads";

// Every download there is, one after the other, with room for a slow machine.
vi.setConfig({ testTimeout: 60_000 });

const TITLE = "The Shepherd and the One Lost Sheep";

let parent: string;
beforeAll(async () => {
  parent = await mkdtemp(join(tmpdir(), "downloads-"));
});
afterAll(async () => {
  await rm(parent, { recursive: true, force: true });
});

it("writes every download into a folder it makes", async () => {
  const paths = await writeDownloads(join(parent, "new"));

  expect(paths.map((path) => basename(path)).sort()).toEqual(
    [
      `${TITLE}.pdf`,
      `${TITLE} - cover.png`,
      `${TITLE} - cover without title.png`,
      ...[1, 2, 3, 4, 5, 6].map((page) => `${TITLE} - page ${page}.png`),
      `${TITLE} - cover, title at the top.png`,
      `${TITLE} - cover, title at the bottom.png`,
      `${TITLE} - longest page.pdf`,
      "Hannah and the Blue Jar.pdf",
    ].sort(),
  );
  for (const path of paths) expect((await stat(path)).size).toBeGreaterThan(0);

  const bytesOf = (name: string) => readFile(join(parent, "new", name));
  const top = await bytesOf(`${TITLE} - cover, title at the top.png`);
  expect(top.equals(await bytesOf(`${TITLE} - cover, title at the bottom.png`))).toBe(false);

  const longest = await readPdf(await bytesOf(`${TITLE} - longest page.pdf`));
  expect(wordsOf(longest.pages[1]!)).toBe(`${longestPage.text} 1`);
});
