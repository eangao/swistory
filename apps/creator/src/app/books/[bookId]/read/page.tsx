import type { Metadata } from "next";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { getDb } from "@swistory/shared/db";
import { toBookView } from "@swistory/story-engine/contract";
import { getBook } from "@swistory/story-engine/store";
import { BookReader } from "@/components/book-reader";
import { bookFiles } from "@/server/book-files";
import { requireAccount } from "@/server/gate";
import { goTo } from "@/server/go-to";

export const metadata: Metadata = { title: "Read" };

// Long enough to read a book through; the addresses are made again on every visit.
const ADDRESS_SECONDS = 60 * 60;

export default async function ReadPage({ params }: { params: Promise<{ bookId: string }> }) {
  const account = await requireAccount();
  const book = await getBook(getDb(), (await params).bookId, { ownerId: account.id });
  // A child only ever sees what an adult approved, so an unfinished book is not read here.
  if (!book || book.state !== "approved") goTo("/books");

  const files = bookFiles();
  const view = await toBookView(book, (key) => files.urlFor(key, { expiresInSeconds: ADDRESS_SECONDS }));

  return <BookReader book={view} settings={accountSettingsSchema.parse(account.settings)} backHref="/books" />;
}
