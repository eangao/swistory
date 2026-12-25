import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { DeleteAccount } from "@/components/delete-account";
import { PlainBar } from "@/components/plain-bar";
import { getAccount } from "@/server/gate";

export const metadata: Metadata = { title: "Delete your account" };

/** For somebody who does not agree to the current terms, and so cannot open Settings. */
export default async function DeleteAccountPage() {
  const account = await getAccount();

  return (
    <div className="flex min-h-screen flex-col">
      <PlainBar />
      <main className="mx-auto w-full max-w-115 px-5 py-8 sm:py-14">
        <Card className="flex flex-col gap-4 sm:p-8">
          <h1 className="font-display text-3xl leading-tight font-bold">Delete your account</h1>
          <p className="wrap-anywhere text-swi-ink-muted">
            Signed in as {account.email}. You do not have to accept the terms to delete.
          </p>
          <DeleteAccount />
          <Link href="/consent" className={buttonVariants({ variant: "ghost" })}>
            Go back
          </Link>
        </Card>
      </main>
    </div>
  );
}
