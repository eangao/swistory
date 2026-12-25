import { SHEET, SHEET_PARTS, SHEET_PICTURE } from "./looks";
import { PageWords } from "./page-words";
import type { ReadBook, ReadPage } from "./read-book";
import { TapPicture } from "./tap-picture";

export type PageSheetProps = {
  page: ReadPage;
  ageBand: ReadBook["ageBand"];
  litWord: number | null;
  drifting: boolean;
  onTap: () => void;
};

/** One story page on its white sheet. */
export function PageSheet({ page, ageBand, litWord, drifting, onTap }: PageSheetProps) {
  return (
    <div className={SHEET}>
      <div className={SHEET_PARTS}>
        <div className={SHEET_PICTURE}>
          <TapPicture page={page} drifting={drifting} onTap={onTap} />
        </div>
        <PageWords text={page.text} ageBand={ageBand} litWord={litWord} />
      </div>
    </div>
  );
}
