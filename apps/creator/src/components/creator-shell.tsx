import Link from "next/link";
import { providerEnv } from "@swistory/shared/env";
import { Badge } from "@swistory/ui/components/badge";
import { buttonVariants } from "@swistory/ui/components/button";
import { isSampleMode } from "@/lib/sample-mode";
import type { Account } from "@/server/gate";
import { AccountMenu } from "./account-menu";
import { Steps, type Step } from "./steps";

// Named in full for a screen reader; a phone shows the number alone.
function Balance({ count, kind }: { count: number; kind: "picture" | "video" }) {
  return (
    <span>
      <span aria-hidden="true">
        {count}
        <span className="hidden sm:inline"> {kind}</span>
      </span>
      <span className="sr-only">
        {count} {kind} {count === 1 ? "credit" : "credits"}
      </span>
    </span>
  );
}

/** The frame of every signed in page: the header, then the page. */
export function CreatorShell({
  account,
  step,
  children,
}: {
  account: Pick<Account, "pictureCredits" | "videoCredits">;
  /** Set on a page inside a book, which then shows the steps in place of the bar's links. */
  step?: Step;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b-(length:--swi-border-width) border-swi-border bg-swi-surface px-4 py-3 sm:px-8">
        <Link href="/books" className="inline-flex min-h-swi-touch items-center font-display text-2xl font-bold text-swi-primary">
          swiStories
        </Link>
        {/* On a phone it takes a row of its own: beside the name it pushes the balances and menu down. */}
        {isSampleMode(providerEnv()) && (
          <div className="order-last w-full sm:order-none sm:w-auto">
            <Badge tone="accent">Sample mode</Badge>
          </div>
        )}
        {/* A phone, and a tablet held upright, give the steps a row of their own. */}
        {step && <Steps step={step} className="order-last w-full lg:order-none lg:w-auto lg:flex-1" />}
        <div className="ml-auto flex items-center gap-2 sm:gap-4">
          {!step && (
            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              <Link href="/books" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                My books
              </Link>
              <Link href="/settings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Settings
              </Link>
            </nav>
          )}
          <p className="flex items-center gap-1.5 rounded-swi-pill bg-swi-track px-3 py-1.5 text-sm font-bold whitespace-nowrap">
            <Balance count={account.pictureCredits} kind="picture" />
            <span aria-hidden="true">·</span>
            <Balance count={account.videoCredits} kind="video" />
          </p>
          <AccountMenu />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-304 flex-1 flex-col gap-6 px-5 py-8 sm:px-8">{children}</main>
    </div>
  );
}
