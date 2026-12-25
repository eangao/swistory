import { cn } from "../lib/utils";
import { SHEET, SHEET_PARTS, SHEET_PICTURE, SHEET_WORDS } from "./looks";
import { PictureFrame } from "./picture-frame";
import type { ReadBook } from "./read-book";

export type EndSheetProps = {
  book: ReadBook;
  /** The closing verse's words, from the lookup. */
  closingVerseText?: string;
};

/** The end, for the child and the grown-up to talk about. */
export function EndSheet({ book, closingVerseText }: EndSheetProps) {
  const { title, kind, scriptureRef, closingVerseRef, translation, questions, cover } = book;

  return (
    <div className={SHEET}>
      <div className={SHEET_PARTS}>
        <div className={SHEET_PICTURE}>
          <PictureFrame picture={cover} alt={`The cover of ${title}`} className="w-full rounded-[16px]" />
        </div>
        <div
          data-scrolls
          // So that a keyboard can scroll it: there is nothing to press inside.
          tabIndex={0}
          role="group"
          aria-label="The End"
          className={cn(
            SHEET_WORDS,
            "rounded-[24px] outline-none focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-swi-primary focus-visible:outline-solid",
          )}
        >
          <div className="my-auto flex flex-col gap-4 text-[18px] leading-normal landscape:text-[20px]">
            <h2 className="font-display text-[36px] leading-none font-bold landscape:text-[56px] landscape:[@media(max-height:500px)]:text-[36px]">
              The End
            </h2>
            {kind === "bible" && scriptureRef && (
              <p className="font-bold text-swi-primary">{`This story is from the Bible: ${scriptureRef}`}</p>
            )}
            {closingVerseRef && (
              <div>
                {closingVerseText && <blockquote>{closingVerseText}</blockquote>}
                <p className="font-bold text-swi-primary">{`${closingVerseRef} (${translation.toUpperCase()})`}</p>
              </div>
            )}
            {questions.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="font-bold">Talk about it</h3>
                <ul className="flex list-disc flex-col gap-2 pl-6">
                  {questions.map((question, index) => (
                    <li key={index}>{question}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
