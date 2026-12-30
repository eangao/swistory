// The book contract. Zod and plain data only, so it is safe in a browser bundle.
export * from "@swistory/shared/db/values";
export { AGE_BANDS, type AgeBandRules } from "./age-bands";
export {
  approvedBook,
  bookSchema,
  characterSchema,
  coverSchema,
  faithfulnessNoteSchema,
  narrationSchema,
  pageSchema,
  pageSchemaFor,
  pageTextFor,
  tapTargetSchema,
  wordTimingSchema,
  wordTimingsSchema,
  type ApprovedBook,
  type Book,
  type Character,
  type Cover,
  type FaithfulnessNote,
  type Narration,
  type Page,
  type TapTarget,
  type WordTiming,
} from "./book";
export {
  CAPABILITY_METHODS,
  inputFileSchema,
  madeFileSchema,
  MOCK_FILE,
  namedPictureSchema,
  storyPlanResultSchema,
  type InputFile,
  type MadeFile,
  type MethodInput,
  type MethodName,
  type MethodOutput,
  type NamedPicture,
  type StoryPlanResult,
} from "./capabilities";
export {
  bookChoicesSchema,
  storyDraftSchema,
  storyDraftSchemaFor,
  type BookChoices,
  type StoryDraft,
} from "./draft";
export { fileRefSchema, fileViewSchema, type FileRef, type FileView } from "./file";
export { countWords, MAX_CHARACTERS } from "./text";
export { bookViewSchema, toBookView, type BookView } from "./view";
