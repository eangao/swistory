import type { Metadata } from "next";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { toBookView } from "@swistory/story-engine/contract";
import { sampleBook } from "@swistory/story-engine/sample/book";
import { BookReader } from "@/components/book-reader";
import { sampleFileUrl } from "@/server/book-files";

export const metadata: Metadata = { title: "Sample book" };

export default async function SamplePage() {
  const book = await toBookView(sampleBook, sampleFileUrl);

  // Nobody is signed in here, so the settings are the defaults.
  return <BookReader book={book} settings={accountSettingsSchema.parse({})} backHref="/" />;
}
