import Link from "next/link";

// The bar of a page outside the signed in frame: the name, and whatever the page adds after it.
export function PlainBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b-(length:--swi-border-width) border-swi-border bg-swi-surface px-5 py-3 sm:px-8">
      <Link href="/" className="inline-flex min-h-swi-touch items-center font-display text-2xl font-bold text-swi-primary">
        swiStories
      </Link>
      {children}
    </header>
  );
}
