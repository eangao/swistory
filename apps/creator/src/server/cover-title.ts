import "server-only";
import { getDb } from "@swistory/shared/db";
import type { Book, Cover, FileRef } from "@swistory/story-engine/contract";
import { drawCoverTitle } from "@swistory/story-engine/export";
import { getOpenParts } from "@swistory/story-engine/stages";
import { bookFileKey, getBook, lockBook, setCoverTitle } from "@swistory/story-engine/store";
import { bookFiles } from "./book-files";
import { errorCodes } from "./gate";

// The picture of the cover with its title on it. No job draws it: a screen asks when it is missing,
// and for a new place. It is drawn and put in the file store with no transaction open, and saved
// only if the cover is still the one it was drawn for.

export type TitleAnswer = { status: "drawn" | "no_art" | "busy" | "changed" | "gone" | "error" };
export type Place = Pick<Cover, "titlePosition" | "showReference">;
type Title = Place & Pick<Cover, "titled">;

const samePlace = (one: Place, other: Place) =>
  one.titlePosition === other.titlePosition && one.showReference === other.showReference;

/** Whether the titled picture is there and, when a place is asked for, drawn for it. */
const isDrawn = (cover: Cover, place: Place | undefined) =>
  cover.titled !== null && (!place || samePlace(cover, place));

/** Draws the title when it is missing, or anew for a new place. */
export async function drawTitle(accountId: string, bookId: string, place?: Place): Promise<TitleAnswer> {
  try {
    return { status: await draw(accountId, bookId, place) };
  } catch (error) {
    console.error("Drawing a cover title failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }
}

async function draw(accountId: string, bookId: string, place: Place | undefined): Promise<TitleAnswer["status"]> {
  const read = await getBook(getDb(), bookId, { ownerId: accountId });
  if (!read) return "gone";
  // Saving again would take the cover's approval away for nothing.
  if (isDrawn(read.cover, place)) return "drawn";

  const { titlePosition, showReference } = place ?? read.cover;
  const { art, artState } = read.cover;
  if (artState !== "ready" || !art) {
    if (!place) return "no_art";
    const saved = await save(read, { titled: null, titlePosition, showReference });
    return saved === "saved" ? "no_art" : saved;
  }

  const files = bookFiles();
  const stored = await files.get(art.key);
  if (!stored) throw new Error("The cover's art is not in the file store");
  const { bytes, mimeType, width, height } = await drawCoverTitle({
    art: stored.bytes,
    title: read.title,
    reference: read.kind === "bible" && showReference ? read.scriptureRef : null,
    position: titlePosition,
  });
  const titled = { key: bookFileKey(read.id, "cover-titled", mimeType), mimeType, width, height };
  await files.put(titled.key, bytes, mimeType);

  // When the save throws the file stays: the book may hold it all the same.
  const saved = await save(read, { titled, titlePosition, showReference });
  if (saved === "saved") return "drawn";
  await removeTitles([titled]);
  return saved;
}

/** Saves under the book's lock, unless the cover is no longer as `read`. */
async function save(read: Book, title: Title): Promise<"saved" | "drawn" | "busy" | "changed" | "gone"> {
  const owner = { ownerId: read.ownerId };
  let replaced: FileRef[] = [];
  const saved = await getDb().transaction(async (tx) => {
    const now = await lockBook(tx, read.id, owner);
    if (!now) return "gone";
    const parts = await getOpenParts({ db: tx }, { accountId: read.ownerId, bookId: read.id });
    if (parts?.cover.open) return "busy";
    const moved =
      (now.state !== "in_review" && now.state !== "approved") ||
      now.cover.art?.key !== read.cover.art?.key ||
      now.title !== read.title ||
      !samePlace(now.cover, read.cover);
    if (moved) return "changed";
    // Somebody else drew it meanwhile, and may have approved it since.
    if (isDrawn(now.cover, title)) return "drawn";
    replaced = await setCoverTitle(tx, read.id, title);
    return "saved";
  });
  await removeTitles(replaced);
  return saved;
}

/** A file left behind does no harm, so one that cannot be removed is only logged. */
export async function removeTitles(unused: FileRef[]): Promise<void> {
  for (const { key } of unused) {
    try {
      await bookFiles().remove(key);
    } catch (error) {
      console.error("Removing a cover title failed:", errorCodes(error)[0] ?? "unknown");
    }
  }
}
