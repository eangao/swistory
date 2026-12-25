import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getClaims } from "@swistory/shared/auth/claims";
import { logAuthFailure } from "@swistory/shared/auth/log-failure";
import { sampleBook } from "@swistory/story-engine/sample/book";
import { buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { cn } from "@swistory/ui/lib/utils";
import { PlainBar } from "@/components/plain-bar";
import { ageLabel } from "@/lib/labels";
import { sampleFileUrl } from "@/server/book-files";

// The bar depends on who is there, so the page is never made ahead of time.
export const dynamic = "force-dynamic";

// The one page search engines may index; the layout asks them to leave the rest.
export const metadata: Metadata = { robots: { index: true, follow: true } };

const STEPS = [
  {
    title: "Tell us your idea",
    body: "A few words is enough. Choose a Bible story or a character-building story.",
  },
  {
    title: "We write the story plan",
    body: "Your idea becomes a full story plan that you can read and change.",
  },
  {
    title: "Check every page",
    body: "Change the words or ask for a new picture. Nothing reaches a child until you approve it.",
  },
  {
    title: "Read, download or watch",
    body: "Read together in the app, print the book, or turn it into a video.",
  },
];

const AUDIENCES = [
  { title: "Parents", body: "Bedtime stories about the things your child is learning right now." },
  { title: "Teachers", body: "A story book for this week's lesson, matched to the age of your class." },
  { title: "Children's ministry", body: "Bible stories that stay true to the passage, with the reference on every book." },
];

const footerLink = "inline-flex min-h-swi-touch items-center font-bold text-swi-primary underline";

/** Only chooses the bar's links, so a session that cannot be read counts as none. */
async function isSignedIn(): Promise<boolean> {
  try {
    return (await getClaims()) !== null;
  } catch (error) {
    logAuthFailure("Reading the session for the landing page", error);
    return false;
  }
}

export default async function HomePage() {
  const signedIn = await isSignedIn();
  const cover = sampleBook.cover.art;

  return (
    <div className="flex min-h-screen flex-col">
      <PlainBar>
        {signedIn ? (
          <Link href="/books" className={buttonVariants({ size: "sm" })}>
            My books
          </Link>
        ) : (
          <div className="flex items-center gap-2">
            <Link href="/sign-in" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Sign in
            </Link>
            <Link href="/create" className={buttonVariants({ size: "sm" })}>
              Make a story
            </Link>
          </div>
        )}
      </PlainBar>

      <main className="mx-auto flex w-full max-w-304 flex-1 flex-col gap-11 px-5 py-8 sm:px-8">
        <section className="grid items-center gap-10 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col items-start gap-5">
            <h1 className="font-display text-4xl leading-[1.05] font-bold text-balance sm:text-[3.5rem]">
              Story books for your child, made from your idea
            </h1>
            <p className="text-lg leading-normal text-pretty text-swi-ink-muted sm:text-xl">
              Bible stories and character-building stories with pictures, read-along narration and video. You
              check every page before your child sees it.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/create" className={buttonVariants({ size: "lg" })}>
                Make a story book
              </Link>
              <Link href="/sample" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
                See a sample book
              </Link>
            </div>
          </div>
          <Card className="flex min-w-0 flex-col gap-1 p-4">
            {cover && (
              <Image
                src={sampleFileUrl(cover.key)}
                alt={`Cover of ${sampleBook.title}`}
                width={cover.width ?? 1024}
                height={cover.height ?? 768}
                unoptimized
                priority
                className="h-auto w-full rounded-swi-field"
              />
            )}
            <h2 className="mt-2 font-display text-[1.375rem] leading-tight font-bold">{sampleBook.title}</h2>
            <p className="text-swi-ink-muted">
              {["Sample book", sampleBook.scriptureRef, ageLabel(sampleBook.ageBand)].join(" · ")}
            </p>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <h2 id="how-it-works" className="font-display text-[2rem] leading-tight font-bold">
            How it works
          </h2>
          <ol aria-labelledby="how-it-works" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <Card as="li" key={step.title} className="flex flex-col gap-2 p-5">
                <span
                  aria-hidden="true"
                  className="flex size-10 items-center justify-center rounded-full bg-swi-accent font-display text-[1.375rem] font-bold"
                >
                  {index + 1}
                </span>
                <h3 className="text-lg font-bold">{step.title}</h3>
                <p className="leading-[1.45] text-swi-ink-muted">{step.body}</p>
              </Card>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-4">
          <h2 id="made-for" className="font-display text-[2rem] leading-tight font-bold">
            Made for the grown-ups who read to children
          </h2>
          <ul aria-labelledby="made-for" className="grid gap-4 md:grid-cols-3">
            {AUDIENCES.map((audience) => (
              <Card as="li" key={audience.title} className="flex flex-col gap-1.5 p-5">
                <h3 className="text-lg font-bold">{audience.title}</h3>
                <p className="leading-[1.45] text-swi-ink-muted">{audience.body}</p>
              </Card>
            ))}
          </ul>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-304 px-5 pb-6 text-[0.9375rem] text-swi-ink-muted sm:px-8">
        <div className="border-t-(length:--swi-border-width) border-swi-border pt-4">
          <p>Stories and pictures are made with AI and checked by you. Children read without an account.</p>
          <p className="flex flex-wrap gap-x-6">
            <Link href="/terms" className={footerLink}>
              Terms
            </Link>
            <Link href="/privacy" className={footerLink}>
              Privacy Notice
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
