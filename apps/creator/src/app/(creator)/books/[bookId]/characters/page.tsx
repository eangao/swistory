import type { Metadata } from "next";
import { CharactersScreen } from "@/components/book/characters-screen";
import { CreatorShell } from "@/components/creator-shell";
import { openMadeBook } from "@/server/book-shown";
import { requireAccount } from "@/server/gate";
import { goTo } from "@/server/go-to";

export const metadata: Metadata = { title: "Characters" };

/** Its action runs under this too: a safety check of the new names and looks. */
export const maxDuration = 60;

export default async function CharactersPage({ params }: { params: Promise<{ bookId: string }> }) {
  const account = await requireAccount();
  const opened = await openMadeBook(account.id, (await params).bookId);
  if ("goTo" in opened) goTo(opened.goTo);

  return (
    <CreatorShell account={account} step="review">
      <CharactersScreen initial={opened.shown} />
    </CreatorShell>
  );
}
