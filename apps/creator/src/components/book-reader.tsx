import Image from "next/image";
import Link from "next/link";
import type { AccountSettings } from "@swistory/shared/db/account-settings";
import type { BookView } from "@swistory/story-engine/contract";
import { buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { cn } from "@swistory/ui/lib/utils";

// A plain stand-in until Read mode exists (roadmap item 4): no movement, no voice, no tap. Both
// reading pages show a book through this and nothing else, so the swap is one place per page.

function Picture({ file, alt }: { file: BookView["cover"]["art"]; alt: string }) {
  if (!file) return null;
  return (
    // Unoptimized: the address is short lived, or already the file itself.
    <Image
      src={file.url}
      alt={alt}
      width={file.width ?? 1024}
      height={file.height ?? 768}
      unoptimized
      className="h-auto w-full rounded-swi-field"
    />
  );
}

export function BookReader({
  book,
  backHref,
}: {
  book: BookView;
  /** Read mode's three settings. The stand-in has nothing for them to change. */
  settings: Pick<AccountSettings, "movement" | "tapSounds" | "autoPageTurn">;
  backHref: "/" | "/books";
}) {
  const bible = book.kind === "bible";
  const back = (
    <Link
      href={backHref}
      // cn, not buttonVariants' className, which only joins: the usual focus outline is the colour
      // of this background and would win.
      className={cn(
        buttonVariants({ variant: "outline", size: "lg" }),
        "min-h-(--swi-touch-read) self-start focus-visible:outline-swi-accent",
      )}
    >
      {backHref === "/" ? "Home" : "My books"}
    </Link>
  );

  return (
    <div className="min-h-screen bg-swi-primary">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 wrap-break-word sm:px-6">
        {back}
        <Card className="flex flex-col gap-3 p-4 sm:p-6">
          <Picture file={book.cover.art} alt={`Cover of ${book.title}`} />
          <h1 className="font-display text-4xl leading-tight font-bold">{book.title}</h1>
          <p className="font-bold text-swi-primary">
            {bible ? "A Bible story" : "A character-building story"}
            {bible && book.cover.showReference && ` · ${book.scriptureRef}`}
          </p>
        </Card>
        {book.pages.map((page) => (
          <Card key={page.id} className="flex flex-col gap-4 p-4 sm:p-6">
            <Picture file={page.picture} alt={`Picture for page ${page.pageNumber}`} />
            <p className="text-2xl leading-normal font-bold">{page.text}</p>
          </Card>
        ))}
        <Card className="flex flex-col gap-3">
          <h2 className="font-display text-4xl font-bold">The End</h2>
          <p className="text-lg font-bold text-swi-primary">
            {bible ? `This story is from the Bible: ${book.scriptureRef}` : `Closing verse: ${book.closingVerseRef}`}
          </p>
          <h3 id="talk-about-it" className="text-xl font-bold">
            Talk about it
          </h3>
          <ul aria-labelledby="talk-about-it" className="flex list-disc flex-col gap-2 pl-6 text-lg">
            {book.questions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </Card>
        {back}
      </main>
    </div>
  );
}
