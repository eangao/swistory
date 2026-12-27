import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@swistory/shared/db";
import { listBookCards, type BookCard } from "@swistory/story-engine/store";
import { buttonVariants } from "@swistory/ui/components/button";
import { cn } from "@swistory/ui/lib/utils";
import { BookCardTile } from "@/components/book-card";
import { CreatorShell } from "@/components/creator-shell";
import { BOOK_FILTERS, inFilter, readFilter } from "@/lib/book-filters";
import { ADDRESS_SECONDS, bookFiles } from "@/server/book-files";
import { errorCodes, requireAccount } from "@/server/gate";
import { getMaking } from "@/server/making";

export const metadata: Metadata = { title: "My books" };

const makeButton = buttonVariants({ size: "lg" });

/** The list does not carry the last job, so it is asked for. A book that cannot be asked about is shown as failed. */
async function wasStopped(accountId: string, { id, state }: BookCard): Promise<boolean> {
  if (state !== "failed") return false;
  try {
    return (await getMaking({ accountId, bookId: id }))?.status === "stopped";
  } catch (error) {
    console.error("Reading a book's last job failed:", errorCodes(error)[0] ?? "unknown");
    return false;
  }
}

/** Each book with what its card shows beside it: the cover's address, which only the file store may make. */
async function toCards(accountId: string, books: BookCard[]) {
  const files = bookFiles();
  return Promise.all(
    books.map(async (book) => {
      const [coverUrl, stopped] = await Promise.all([
        book.cover.art ? files.urlFor(book.cover.art.key, { expiresInSeconds: ADDRESS_SECONDS }) : null,
        wasStopped(accountId, book),
      ]);
      return { book, coverUrl, stopped };
    }),
  );
}

export default async function BooksPage({ searchParams }: { searchParams: Promise<{ show?: string | string[] }> }) {
  const account = await requireAccount();
  const filter = readFilter((await searchParams).show);
  const books = await listBookCards(getDb(), account.id);
  const cards = await toCards(account.id, books.filter((book) => inFilter(filter, book)));

  return (
    <CreatorShell account={account}>
      <div className="flex flex-wrap items-center gap-4">
        {/* Takes focus when a draft is deleted, since its card goes. */}
        <h1
          id="my-books"
          tabIndex={-1}
          className="flex-1 rounded-swi-chip font-display whitespace-nowrap text-4xl leading-tight font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
        >
          My books
        </h1>
        {/* With no books yet, the one below is the only one. */}
        {books.length > 0 && (
          <Link href="/create" className={makeButton}>
            Make a new story
          </Link>
        )}
      </div>

      {books.length === 0 ? (
        <div className="flex flex-col items-start gap-4">
          <div className="text-lg text-swi-ink-muted">
            <p>You have no books yet.</p>
            <p>Your first story book starts with one idea.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/create" className={makeButton}>
              Make a new story
            </Link>
            <Link href="/sample" className={buttonVariants({ variant: "ghost", size: "lg" })}>
              See a sample book
            </Link>
          </div>
        </div>
      ) : (
        <>
          <nav aria-label="Filter books" className="flex flex-wrap gap-2">
            {BOOK_FILTERS.map((each) => (
              <Link
                key={each.filter}
                href={each.href}
                aria-current={each.filter === filter ? "page" : undefined}
                className={
                  each.filter === filter
                    ? cn(buttonVariants({ variant: "accent", size: "sm" }))
                    : cn(buttonVariants({ variant: "ghost", size: "sm" }), "border-swi-border bg-swi-surface text-swi-ink")
                }
              >
                {each.label}
              </Link>
            ))}
          </nav>

          {cards.length === 0 ? (
            <p className="flex flex-wrap items-center gap-x-2 text-lg text-swi-ink-muted">
              No books match this choice.
              <Link href="/books" className="inline-flex min-h-swi-touch items-center font-bold text-swi-primary underline">
                All books
              </Link>
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {cards.map(({ book, coverUrl, stopped }) => (
                <BookCardTile key={book.id} book={book} coverUrl={coverUrl} stopped={stopped} />
              ))}
              <li className="flex min-w-0">
                <Link
                  href="/create"
                  className="flex min-h-60 flex-1 items-center justify-center rounded-swi-card border-2 border-dashed border-swi-border-strong p-3.5 text-center text-lg font-bold text-swi-primary outline-none hover:bg-swi-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
                >
                  Make a new story
                </Link>
              </li>
            </ul>
          )}
        </>
      )}
    </CreatorShell>
  );
}
