import type { Metadata } from "next";
import Link from "next/link";
import { outstandingConsent, PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { Button, buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { ConsentForm } from "@/components/consent-form";
import { PlainBar } from "@/components/plain-bar";
import { getAccount } from "@/server/gate";
import { goTo } from "@/server/go-to";
import { safeNext } from "@/server/safe-next";
import { signOut } from "@/server/session-actions";

export const metadata: Metadata = { title: "Before you carry on" };

export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const account = await getAccount();
  const next = safeNext((await searchParams).next);
  const documents = outstandingConsent(account);
  if (documents.length === 0) goTo(next);

  return (
    <div className="flex min-h-screen flex-col">
      <PlainBar />
      <main className="mx-auto w-full max-w-115 px-5 py-8 sm:py-14">
        <Card className="flex flex-col gap-4 sm:p-8">
          <h1 className="font-display text-3xl leading-tight font-bold">Before you carry on</h1>
          <ConsentForm
            documents={documents}
            versions={{ terms: TERMS_VERSION, privacy: PRIVACY_VERSION }}
            next={next}
          />
          <form action={signOut} className="flex justify-center">
            <Button type="submit" variant="ghost">
              Sign out
            </Button>
          </form>
          <Link href="/consent/delete" className={buttonVariants({ variant: "ghost" })}>
            Delete my account and books instead
          </Link>
        </Card>
      </main>
    </div>
  );
}
