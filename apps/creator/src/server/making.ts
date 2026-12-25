import "server-only";
import { getDb } from "@swistory/shared/db";
import { triggerConfigured } from "@swistory/shared/env";
import * as stages from "@swistory/story-engine/stages";
import { isTrouble, triggerRuns } from "@/trigger/runs";
import { bookFiles } from "./book-files";

// The making job, as the screens call it. Each function takes the account's id and checks that the
// book is that account's; who is asking is the page's or the action's to check. Nothing here needs
// a request, so the try-out script (src/scripts/making.ts) calls the same functions.

const log: stages.Log = (event, fields) => {
  if (isTrouble(event)) console.error(event, fields);
  else console.info(event, fields);
};

const startDeps = (): stages.StartDeps => ({
  db: getDb(),
  credits: stages.noCredits,
  runs: triggerConfigured() ? triggerRuns : null,
  log,
  now: () => new Date(),
});

/** A stage function with its deps filled in. */
const withDeps =
  <Asked, Answer>(start: (deps: stages.StartDeps, asked: Asked) => Promise<Answer>) =>
  (asked: Asked): Promise<Answer> =>
    start(startDeps(), asked);

/** Create my story book, Try again, and Carry on: which one it is, is worked out. */
export const startBook = withDeps(stages.startBook);
export const startMissingPictures = withDeps(stages.startMissingPictures);
export const startPagePicture = withDeps(stages.startPagePicture);
export const startCover = withDeps(stages.startCover);
export const startPageWords = withDeps(stages.startPageWords);
export const startNarration = withDeps(stages.startNarration);
/** Throws on a name or a look the contract does not take: a form checks them first. */
export const startCharacters = withDeps(stages.startCharacters);
/** Carry on or Try again for the last job that changed the characters. */
export const continueCharacters = withDeps(stages.continueCharacters);

export const cancelMaking = withDeps(stages.cancelMaking);

/** The making screen's data. Cheap enough to ask for every two seconds. */
export const getMaking = (asked: stages.Asked) => stages.getMaking({ db: getDb(), files: bookFiles() }, asked);
/** What the review screen reads of the cover and each page, beside the book itself. */
export const getOpenParts = (asked: stages.Asked) => stages.getOpenParts({ db: getDb() }, asked);
