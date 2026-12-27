import type { Metadata } from "next";
import { BookScreen } from "@/components/book/book-screen";
import { CreatorShell } from "@/components/creator-shell";
import { openBook } from "@/server/book-shown";
import { requireAccount } from "@/server/gate";
import { goTo } from "@/server/go-to";

export const metadata: Metadata = { title: "Your book" };

/** Its actions run under this too: a safety check, or drawing the title on the cover. */
export const maxDuration = 60;

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ check?: string | string[] }>;
}) {
  const account = await requireAccount();
  const opened = await openBook(account.id, (await params).bookId);
  if ("goTo" in opened) goTo(opened.goTo);

  return (
    <CreatorShell account={account} step="review">
      {/* No key from what was read: a server action draws this page again, and a new key would throw
          away what is being typed. */}
      <BookScreen initial={opened.shown} check={(await searchParams).check === "1"} />
    </CreatorShell>
  );
}
