import type { Metadata } from "next";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { toBookView } from "@swistory/story-engine/contract";
import { sampleBook } from "@swistory/story-engine/sample/book";
import { ReadMode, toReadBook } from "@swistory/ui/read-mode";
import { sampleFileUrl } from "@/server/book-files";
import { closingVerseOf } from "@/server/closing-verse";

export const metadata: Metadata = { title: "Sample book" };

export default async function SamplePage() {
  // Nobody is signed in here, so the settings are the defaults.
  const { voiceId, movement, tapSounds, autoPageTurn } = accountSettingsSchema.parse({});
  const book = toReadBook(await toBookView(sampleBook, sampleFileUrl), { voiceId });
  const verse = await closingVerseOf(sampleBook);

  return (
    <ReadMode
      book={book}
      settings={{ movement, tapSounds, autoPageTurn }}
      backHref="/"
      {...(verse?.words && { closingVerseText: verse.words })}
    />
  );
}
