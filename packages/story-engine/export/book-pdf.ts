import type { FileStore } from "@swistory/shared/storage";
import PDFDocument from "pdfkit";
import { lookUpClosingVerse } from "../bible";
import type { ApprovedBook } from "../contract";
import { checkApproved } from "./approved";
import { drawCoverTitle } from "./cover-title";
import { downloadName } from "./file-name";
import { drawableLine } from "./letters";
import { drawCoverPage, drawEndPage, drawStoryPage, PDF_FONT, type EndPage, type Pdf } from "./pdf-pages";
import { openPicture, readPicture, toPrintJpeg, type Picture } from "./pictures";

export type Download = { bytes: Uint8Array; mimeType: "application/pdf" | "image/png"; fileName: string };

const MAKER = "swiStories";

/** The cover with its title. Always drawn from the art: the stored titled cover may be empty or old. */
export async function coverPictureOf(book: ApprovedBook, files: FileStore): Promise<Picture> {
  const { art, titlePosition: position, showReference } = book.cover;
  const { bytes } = await readPicture(files, art, "the cover");
  const reference = book.kind === "bible" && showReference ? book.scriptureRef : null;
  const titled = await drawCoverTitle({ art: bytes, title: book.title, reference, position });
  return openPicture(titled.bytes, "the cover");
}

/** What kind of story it is, as Read mode says it. */
function coverLineOf({ kind, scriptureRef, value }: ApprovedBook): string {
  if (kind === "bible") return ["A Bible story", drawableLine(scriptureRef ?? "")].filter(Boolean).join(" · ");
  const name = drawableLine(value ?? "");
  return ["A character-building story", name.charAt(0).toUpperCase() + name.slice(1)].filter(Boolean).join(" · ");
}

async function verseOf({ closingVerseRef, translation }: ApprovedBook): Promise<EndPage["verse"]> {
  if (!closingVerseRef) return null;
  const verse = await lookUpClosingVerse(closingVerseRef, translation);
  // The tidy form names what was looked up. A typed "Eph 4:25 NIV" must not stand under the words of the WEB.
  const reference = drawableLine(verse.found ? verse.reference : closingVerseRef);
  return {
    words: verse.found ? verse.text : null,
    reference: reference && `${reference} (${translation.toUpperCase()})`,
  };
}

async function drawBook(doc: Pdf, book: ApprovedBook, files: FileStore) {
  // One picture at a time, so that only one is in memory unpacked.
  drawCoverPage(doc, await toPrintJpeg(await coverPictureOf(book, files)), coverLineOf(book));
  for (const { picture, text, pageNumber } of book.pages) {
    const opened = await readPicture(files, picture, `page ${pageNumber}`);
    drawStoryPage(doc, await toPrintJpeg(opened), { text, pageNumber, ageBand: book.ageBand });
  }
  const from = ["This story is from the Bible", drawableLine(book.scriptureRef ?? "")].filter(Boolean).join(": ");
  drawEndPage(doc, {
    from: book.kind === "bible" ? from : null,
    verse: await verseOf(book),
    questions: book.questions,
  });
}

function bytesOf(doc: Pdf): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

/** The whole book as one PDF: the cover, every story page, and the end page. */
export async function makeBookPdf(book: ApprovedBook, files: FileStore): Promise<Download> {
  const approved = checkApproved(book);
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    autoFirstPage: false,
    font: PDF_FONT,
    lang: approved.language,
    displayTitle: true,
    info: { Title: approved.title, Creator: MAKER, Producer: MAKER },
  });
  try {
    const [bytes] = await Promise.all([bytesOf(doc), drawBook(doc, approved, files).then(() => doc.end())]);
    return { bytes, mimeType: "application/pdf", fileName: downloadName(approved.title, null, "pdf") };
  } catch (error) {
    doc.destroy();
    throw error;
  }
}
