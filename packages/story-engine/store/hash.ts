import { createHash } from "node:crypto";

/** A page's words as they are spoken: a change of spacing alone does not make a narration stale. */
export const hashWords = (text: string) =>
  createHash("sha256").update(text.split(/\s+/).filter(Boolean).join(" ")).digest("hex");
