import type { PictureStyle } from "@swistory/shared/db/values";

/**
 * The address of a style's thumbnail, or null for the stand-in tile. The thumbnails are roadmap
 * item 11's, and this is the one place it changes.
 */
export function stylePicture(id: PictureStyle): string | null {
  void id;
  return null;
}
