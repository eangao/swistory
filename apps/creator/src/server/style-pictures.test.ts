import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStylePictures } from "./style-pictures";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "swi-styles-"));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(folder, { recursive: true });
});
const put = (...names: string[]) => Promise.all(names.map((name) => writeFile(join(folder, name), "x")));

describe("readStylePictures", () => {
  it("answers the address of each sample that is there", async () => {
    await put("soft-watercolor.webp", "clay-3d.webp");

    expect(await readStylePictures(folder)).toEqual({
      "soft-watercolor": "/styles/soft-watercolor.webp",
      "clay-3d": "/styles/clay-3d.webp",
    });
  });

  it("passes over every other file", async () => {
    await put(".gitkeep", "oil-painting.webp", "flat-pastel.png", "clay-3d.webp.txt", "Crayon-Drawing.webp", "constructor.webp");

    expect(await readStylePictures(folder)).toEqual({});
  });

  it("answers none for an empty folder, and for one that is not there", async () => {
    expect(await readStylePictures(folder)).toEqual({});
    expect(await readStylePictures(join(folder, "not-there"))).toEqual({});
  });

  it("looks in the app's own public/styles when it is told no folder", async () => {
    await mkdir(join(folder, "public/styles"), { recursive: true });
    await put("public/styles/pencil-sketch.webp");
    vi.spyOn(process, "cwd").mockReturnValue(folder);

    expect(await readStylePictures()).toEqual({ "pencil-sketch": "/styles/pencil-sketch.webp" });
  });
});
