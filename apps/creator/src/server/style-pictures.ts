import "server-only";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { pictureStyle, type PictureStyle } from "@swistory/shared/db/values";

/** The address of each style's sample. A style with none keeps the stand-in tile. */
export type StylePictures = Partial<Record<PictureStyle, string>>;

/** Where the app runs, on this computer and deployed. next.config.ts carries the files along. */
const ownFolder = () => join(/* turbopackIgnore: true */ process.cwd(), "public/styles");

/** The samples there are, by the names in the folder: adding a file is all a new one needs. */
export async function readStylePictures(folder = ownFolder()): Promise<StylePictures> {
  // A tile with no sample is no reason to lose the page.
  const names = await readdir(folder).catch((): string[] => []);
  const there = pictureStyle.options.filter((id) => names.includes(`${id}.webp`));
  return Object.fromEntries(there.map((id) => [id, `/styles/${id}.webp`]));
}
