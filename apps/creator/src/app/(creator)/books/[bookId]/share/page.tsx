import type { Metadata } from "next";
import { ShareScreen } from "@/components/book/share-screen";
import { CreatorShell } from "@/components/creator-shell";
import { openMadeBook } from "@/server/book-shown";
import { requireAccount } from "@/server/gate";
import { goTo } from "@/server/go-to";

export const metadata: Metadata = { title: "Share" };

/** Its actions run under this too: drawing the title on the cover, and deleting every file of a book. */
export const maxDuration = 60;

export default async function SharePage({ params }: { params: Promise<{ bookId: string }> }) {
  const account = await requireAccount();
  const opened = await openMadeBook(account.id, (await params).bookId);
  if ("goTo" in opened) goTo(opened.goTo);

  return (
    <CreatorShell account={account} step="share">
      <ShareScreen initial={opened.shown} />
    </CreatorShell>
  );
}
