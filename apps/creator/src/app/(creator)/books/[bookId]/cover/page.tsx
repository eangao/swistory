import type { Metadata } from "next";
import { CoverScreen } from "@/components/book/cover-screen";
import { CreatorShell } from "@/components/creator-shell";
import { openMadeBook } from "@/server/book-shown";
import { requireAccount } from "@/server/gate";
import { goTo } from "@/server/go-to";

export const metadata: Metadata = { title: "Book cover" };

/** Its actions run under this too: a safety check, and drawing the title on the cover. */
export const maxDuration = 60;

export default async function CoverPage({ params }: { params: Promise<{ bookId: string }> }) {
  const account = await requireAccount();
  const opened = await openMadeBook(account.id, (await params).bookId);
  if ("goTo" in opened) goTo(opened.goTo);

  return (
    <CreatorShell account={account} step="review">
      <CoverScreen initial={opened.shown} />
    </CreatorShell>
  );
}
