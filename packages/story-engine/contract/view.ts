import { z } from "zod";
import { bookObject, characterObject, coverObject, narrationObject, pageObject, type Book } from "./book";
import { fileViewSchema, type FileRef, type FileView } from "./file";

/** A book with an address on every file: what Read mode and the reader app receive. */
export const bookViewSchema = bookObject.extend({
  cover: coverObject.extend({ art: fileViewSchema.nullable(), titled: fileViewSchema.nullable() }),
  characters: z.array(characterObject.extend({ reference: fileViewSchema.nullable() })),
  pages: z.array(
    pageObject.extend({
      picture: fileViewSchema.nullable(),
      narrations: z.array(narrationObject.extend({ audio: fileViewSchema })),
    }),
  ),
});
export type BookView = z.infer<typeof bookViewSchema>;

/** `urlFor` turns a key into an address; a screen never builds one from a key itself. */
export async function toBookView(book: Book, urlFor: (key: string) => string | Promise<string>): Promise<BookView> {
  const view = async (file: FileRef): Promise<FileView> => ({ ...file, url: await urlFor(file.key) });
  const maybe = async (file: FileRef | null) => (file ? view(file) : null);

  const [art, titled, characters, pages] = await Promise.all([
    maybe(book.cover.art),
    maybe(book.cover.titled),
    Promise.all(
      book.characters.map(async (character) => ({ ...character, reference: await maybe(character.reference) })),
    ),
    Promise.all(
      book.pages.map(async (page) => ({
        ...page,
        picture: await maybe(page.picture),
        narrations: await Promise.all(
          page.narrations.map(async (narration) => ({ ...narration, audio: await view(narration.audio) })),
        ),
      })),
    ),
  ]);
  return { ...book, cover: { ...book.cover, art, titled }, characters, pages };
}
