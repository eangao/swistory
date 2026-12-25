import type { Metadata } from "next";
import { CreatorShell } from "@/components/creator-shell";
import { requireAccount } from "@/server/gate";

export const metadata: Metadata = { title: "My books" };

export default async function BooksPage() {
  const account = await requireAccount();

  return (
    <CreatorShell account={account}>
      <h1 className="font-display text-4xl leading-tight font-bold">My books</h1>
    </CreatorShell>
  );
}
