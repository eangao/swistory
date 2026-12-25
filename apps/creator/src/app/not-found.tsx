import Link from "next/link";
import { buttonVariants } from "@swistory/ui/components/button";
import { PlainBar } from "@/components/plain-bar";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <PlainBar />
      <main className="mx-auto flex w-full max-w-115 flex-col items-start gap-4 px-5 py-10">
        <h1 className="font-display text-3xl leading-tight font-bold">Page not found</h1>
        <p className="text-swi-ink-muted">We could not find that page.</p>
        <Link href="/" className={buttonVariants()}>
          Go to the start
        </Link>
      </main>
    </div>
  );
}
