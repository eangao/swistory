"use client";

import { Button } from "@swistory/ui/components/button";
import { PlainBar } from "@/components/plain-bar";

// The error's own words are never shown: they can name a table or a service.
export default function ErrorPage({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <div className="flex min-h-screen flex-col">
      <PlainBar />
      <main className="mx-auto flex w-full max-w-115 flex-col items-start gap-4 px-5 py-10">
        <h1 className="font-display text-3xl leading-tight font-bold">Something went wrong</h1>
        <p className="text-swi-ink-muted">We could not show this page.</p>
        <Button onClick={() => unstable_retry()}>Try again</Button>
      </main>
    </div>
  );
}
