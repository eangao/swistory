import type { BookShown } from "@/lib/book-shown";

// Stands in for the actions a screen of a book calls, in a test of the screen:
// vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
// vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));

export const readBook = vi.fn();
export const makeNewPicture = vi.fn();
export const makeNewCover = vi.fn();
export const rewriteWords = vi.fn();
export const drawMissingPictures = vi.fn();
export const makeVoices = vi.fn();
export const changeCharacters = vi.fn();
export const continueBook = vi.fn();
export const stopMaking = vi.fn();
export const deleteStoryBook = vi.fn();

export const approvePage = vi.fn();
export const approveCover = vi.fn();
export const approveAll = vi.fn();
export const drawCover = vi.fn();
export const savePageWords = vi.fn();
export const savePageTapLabel = vi.fn();
export const saveBookQuestions = vi.fn();
export const saveBookTitle = vi.fn();
export const readPassage = vi.fn();

const ACTIONS = [
  readBook,
  makeNewPicture,
  makeNewCover,
  rewriteWords,
  drawMissingPictures,
  makeVoices,
  changeCharacters,
  continueBook,
  stopMaking,
  deleteStoryBook,
  approvePage,
  approveCover,
  approveAll,
  drawCover,
  savePageWords,
  savePageTapLabel,
  saveBookQuestions,
  saveBookTitle,
  readPassage,
];

/** Before each test: every action answers that something went wrong until the test says otherwise. */
export const resetActions = () =>
  ACTIONS.forEach((action) => action.mockReset().mockResolvedValue({ status: "error" }));

/** What the server has from now on. */
export const serverHas = (shown: BookShown) => void readBook.mockImplementation(async () => ({ status: "shown", shown }));

/** An answer that comes when the test says. Wrap `give` in act. */
export function later() {
  let give!: (value: unknown) => void;
  const promise = new Promise((resolve) => (give = resolve));
  return { promise, give };
}
