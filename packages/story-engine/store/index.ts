// The book store: the only code that turns rows into a book and back. Every function takes the
// database first: the app passes getDb(), a test its own. No function checks who is asking, except
// getBook with an ownerId: an app reads the book as its owner before it changes it.
export { ensureAccount } from "./accounts";
export {
  approveAll,
  approveCover,
  approvePage,
  setBookState,
  type SeenBook,
  type SeenCover,
  type SeenPage,
} from "./approval";
export { listBookCards, type BookCard } from "./cards";
export { BookStoreError, type BookStoreErrorCode } from "./errors";
export { bookFileKey } from "./files";
export { lockBook, restPictures, saveCharacterLook, saveRewrite } from "./making";
export { getApprovedBook, getBook, listApprovedBooks, listBooks, type BookSummary } from "./read";
export {
  createBook,
  deleteBook,
  saveStory,
  setChoices,
  setFaithfulness,
  setQuestions,
  setVisibility,
} from "./write-book";
export {
  saveNarration,
  setCharacter,
  setCharacterReference,
  setCharacterReferenceState,
  setCoverArt,
  setCoverArtState,
  setCoverTitle,
  setPagePicture,
  setPageWords,
  setPictureState,
  setTapTarget,
  setTitle,
  type NewNarration,
} from "./write-parts";
