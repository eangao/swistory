import { setTimeout } from "node:timers/promises";
import { getDb } from "@swistory/shared/db";
import { accounts } from "@swistory/shared/db/schema";
import { triggerConfigured } from "@swistory/shared/env";
import { sampleBook } from "@swistory/story-engine/sample/book";
import { RunError } from "@swistory/story-engine/stages";
import { createBook, getBook } from "@swistory/story-engine/store";
import { eq } from "drizzle-orm";
import { z } from "zod";
import * as making from "@/server/making";

// `npm run making -- <command>`: the engineer's, to try the making job before it has a screen. It
// calls what the screens will call, on the database in apps/creator/.env.local (the script line in
// the root package.json loads the file). It prints ids, states, and codes, never a book's words.

const LIST = `npm run making -- <command>

  start <email>             make a draft of the sample book for that account, start it, and watch
  watch <bookId>            watch the last job of a book until it ends
  cancel <bookId>           cancel the book, or the change of its characters
  again <bookId>            carry on or try again, whichever it is
  missing <bookId>          make the pictures that could not be made
  picture <bookId> <page>   a new picture for one page
  characters <bookId>       change the first character's look a little, and draw everything again
  again-characters <bookId> carry on or try again with the change of the characters`;

const WATCH_MS = 2000;

type Asked = { accountId: string; bookId: string };

/** Says why nothing could be done. The words are ours, so they may be printed. */
class Refused extends Error {}

async function ownerOf(bookId: string): Promise<Asked> {
  const book = await getBook(getDb(), bookId);
  if (!book) throw new Refused("no such book");
  return { accountId: book.ownerId, bookId };
}

/** Prints the job a start answered. */
async function report(starting: ReturnType<typeof making.startBook>) {
  const started = await starting;
  if (!started.ok) throw new Refused(started.reason);
  console.log(`job ${started.jobId}`);
}

function lineOf({ status, failureCode, steps, next }: NonNullable<Awaited<ReturnType<typeof making.getMaking>>>) {
  const counts = Object.entries(steps).flatMap(([name, step]) => (step ? [`${name} ${step.done} of ${step.of}`] : []));
  const then = next ? `next ${next.action} (${next.priceCode ?? "free"})` : "next nothing";
  return [failureCode ? `${status} ${failureCode}` : status, ...counts, then].join(" | ");
}

/** A line each time something changed, until the job has ended. */
async function watch(asked: Asked) {
  let last = "";
  for (;;) {
    const now = await making.getMaking(asked);
    if (!now) throw new Refused("this book has had no job to watch");
    const line = lineOf(now);
    if (line !== last) console.log(line);
    last = line;
    if (now.status !== "making") return;
    await setTimeout(WATCH_MS);
  }
}

async function start(email: string) {
  // Asked first, so that no draft is left behind.
  if (!triggerConfigured()) throw new Refused("not_switched_on");
  const found = await getDb().select({ id: accounts.id }).from(accounts).where(eq(accounts.email, email));
  const [account] = found;
  if (!account || found.length > 1) throw new Refused(`${found.length} accounts have that email`);

  const { id: bookId } = await createBook(getDb(), account.id, sampleBook);
  console.log(`book ${bookId}`);
  const asked = { accountId: account.id, bookId };
  await report(making.startBook(asked));
  await watch(asked);
}

async function cancel(asked: Asked) {
  const cancelled = await making.cancelMaking(asked);
  if (!cancelled.ok) throw new Refused(cancelled.reason);
  console.log(`cancelled | credits back: ${cancelled.creditsBack ? "yes" : "no"}`);
}

const CHANGE = " Wears a small green leaf.";

async function changeFirstCharacter(asked: Asked) {
  const first = (await getBook(getDb(), asked.bookId))?.characters[0];
  if (!first) throw new Refused("the book has no characters yet");
  const { id: characterId, name, description } = first;
  // Taken away again the second time, so there is always something to change.
  const changed = description.endsWith(CHANGE) ? description.slice(0, -CHANGE.length) : description + CHANGE;
  await report(making.startCharacters({ ...asked, changes: [{ characterId, name, description: changed }] }));
}

const onBook = (work: (asked: Asked) => Promise<void>) => async (bookId: string) => work(await ownerOf(bookId));

const COMMANDS = {
  start,
  watch: onBook(watch),
  cancel: onBook(cancel),
  again: onBook((asked) => report(making.startBook(asked))),
  missing: onBook((asked) => report(making.startMissingPictures(asked))),
  picture: async (bookId: string, page: string) =>
    report(making.startPagePicture({ ...(await ownerOf(bookId)), pageNumber: Number(page) })),
  characters: onBook(changeFirstCharacter),
  "again-characters": onBook((asked) => report(making.continueCharacters(asked))),
};

const given = z.union([
  z.tuple([z.literal("start"), z.email()]),
  z.tuple([z.literal("picture"), z.uuid(), z.string().regex(/^[1-9]\d?$/)]),
  z.tuple([z.enum(["watch", "cancel", "again", "missing", "characters", "again-characters"]), z.uuid()]),
]);

async function main() {
  const asked = given.safeParse(process.argv.slice(2));
  if (!asked.success) {
    console.log(LIST);
    process.exitCode = 1;
    return;
  }
  // Before the try: its error names a missing env value, and quotes none.
  const db = getDb();
  try {
    const [command, id, page = ""] = asked.data;
    await COMMANDS[command](id, page);
  } catch (error) {
    // Any other message may quote the words of a book.
    throw error instanceof Refused ? error : new RunError(error);
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "unknown");
  process.exitCode = 1;
});
