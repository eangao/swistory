import { z } from "zod";

const size = z.number().int().positive().nullable();

export const mimeType = z.string().regex(/^[a-z]+\/[a-z0-9.+-]+$/, "Not a file type");

export const sizedTogether = (file: { width: number | null; height: number | null }) =>
  (file.width === null) === (file.height === null);

export const SIZED_TOGETHER = { message: "A width needs a height", path: ["width"] };

// The key is a place in the file store. Nothing with a scheme, a leading slash, or a step up.
const key = z
  .string()
  .max(500)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, "A file reference holds a key, never an address")
  .refine((text) => !text.split("/").includes(".."), "A key never steps up");

export const fileRefObject = z.object({ key, mimeType, width: size, height: size });

/** A file in the file store. `width` and `height` are null for sound. */
export const fileRefSchema = fileRefObject.refine(sizedTogether, SIZED_TOGETHER);
export type FileRef = z.infer<typeof fileRefSchema>;

/** The same with an address a browser can open. Made only by `toBookView`. */
export const fileViewSchema = fileRefObject.extend({ url: z.string().min(1) }).refine(sizedTogether, SIZED_TOGETHER);
export type FileView = z.infer<typeof fileViewSchema>;
