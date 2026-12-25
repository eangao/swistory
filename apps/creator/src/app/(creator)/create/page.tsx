import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@swistory/ui/components/button";
import { cn } from "@swistory/ui/lib/utils";
import { CreatorShell } from "@/components/creator-shell";
import { requireAccount } from "@/server/gate";

export const metadata: Metadata = { title: "Make a new story" };

export default async function CreatePage() {
  const account = await requireAccount();

  return (
    <CreatorShell account={account}>
      <h1 className="font-display text-4xl leading-tight font-bold">Make a new story</h1>
      <p className="text-lg text-swi-ink-muted">This part of swiStories is being built.</p>
      <Link href="/books" className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
        Back to My books
      </Link>
    </CreatorShell>
  );
}
