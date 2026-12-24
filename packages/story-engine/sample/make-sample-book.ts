import type { Db } from "@swistory/shared/db";
import type { FileStore } from "@swistory/shared/storage";
import type { Book, Capability, FileRef, MadeFile, MethodInput, MethodName } from "../contract";
import { readMadeFile, recordedCall, resolveProvider } from "../providers";
import {
  bookFileKey,
  createBook,
  getBook,
  saveNarration,
  saveStory,
  setBookState,
  setCharacterReference,
  setCoverArt,
  setFaithfulness,
  setPagePicture,
} from "../store";
import { SAMPLE_VOICE_ID, sampleBook } from "./book";

/**
 * Makes the sample book for an account the way a job will make a real one: through the mock
 * adapters, the file store, and the book store. It always uses the mocks, whatever PROVIDER_* says.
 * The book ends `in_review`, since no adult has approved it; `approveAll` does that.
 */
export async function makeSampleBook(db: Db, files: FileStore, ownerId: string): Promise<Book> {
  const { kind, idea, storyPlan, scriptureRef, value, ageBand, pageCount, styleId, translation } = sampleBook;
  const { id: bookId } = await createBook(db, ownerId, {
    kind,
    idea,
    storyPlan,
    scriptureRef,
    value,
    ageBand,
    pageCount,
    styleId,
    translation,
  });

  const call = async <C extends Capability, M extends MethodName<C>>(capability: C, method: M, input: MethodInput<C, M>) =>
    (await recordedCall(db, { adapter: resolveProvider(capability, {}), method, input, accountId: ownerId, bookId }))
      .output;

  const keep = async (name: string, made: MadeFile): Promise<FileRef> => {
    const { mimeType, width, height } = made;
    const key = bookFileKey(bookId, name, mimeType);
    await files.put(key, await readMadeFile(made), mimeType);
    return { key, mimeType, width, height };
  };

  // Every picture passes the safety check before it is anywhere an adult could see it.
  const keepPicture = async (name: string, made: MadeFile): Promise<FileRef> => {
    const { safe } = await call("picture_check", "check", { picture: { url: made.url, mimeType: made.mimeType } });
    if (!safe) throw new Error(`The sample's own picture was refused: ${name}`);
    return keep(name, made);
  };

  await setBookState(db, bookId, "making");

  // The mock reads no passage. The real words come from the lookup (item 5), never from here.
  const passageText = `(${scriptureRef})`;
  await saveStory(
    db,
    bookId,
    await call("story", "writeStory", { kind, plan: storyPlan, ageBand, pageCount, scriptureRef, passageText }),
  );
  const book = (await getBook(db, bookId))!;
  await setFaithfulness(
    db,
    bookId,
    await call("faithfulness", "check", {
      scriptureRef: scriptureRef!,
      passageText,
      pages: book.pages.map((page) => page.text),
    }),
  );

  const references = [];
  for (const { id, position, name, description } of book.characters) {
    const made = await call("picture", "characterReference", { character: { name, description }, styleId });
    const file = await keepPicture(`character-${position}`, made);
    await setCharacterReference(db, id, file);
    references.push({ url: await files.urlFor(file.key, { expiresInSeconds: 600 }), mimeType: file.mimeType });
  }
  for (const { id, pageNumber, illustrationPrompt: scene } of book.pages) {
    const made = await call("picture", "pagePicture", { scene, styleId, ageBand, references });
    await setPagePicture(db, id, await keepPicture(`page-${pageNumber}`, made));
  }
  const { illustrationPrompt: scene, titlePosition } = book.cover;
  const cover = await call("picture", "coverArt", { scene, styleId, ageBand, references, titlePosition });
  await setCoverArt(db, bookId, await keepPicture("cover", cover));

  for (const { id, pageNumber, text } of book.pages) {
    const { audio, durationMs, words } = await call("voice", "narrate", {
      text,
      voiceId: SAMPLE_VOICE_ID,
      language: book.language,
    });
    const file = await keep(`page-${pageNumber}`, audio);
    await saveNarration(db, id, { voiceId: SAMPLE_VOICE_ID, audio: file, durationMs, words, text });
  }

  await setBookState(db, bookId, "in_review");
  return (await getBook(db, bookId))!;
}
