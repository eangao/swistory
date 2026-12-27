import { useId } from "react";
import { Button } from "@swistory/ui/components/button";
import type { BookCost } from "@/server/book-costs";
import { Spinner } from "./spinner";
import { NO_PRICE, Trouble, type TroubleKind } from "./trouble";

const costWords = ({ credits, kind }: BookCost) => `${credits} ${kind} ${credits === 1 ? "credit" : "credits"}`;

/** "Create my story book", with what it costs. */
export function StartButton({
  cost,
  hasPlan,
  planShown,
  starting,
  trouble,
  bookId,
  onStart,
}: {
  cost: BookCost | null;
  /** There is a plan with words. */
  hasPlan: boolean;
  /** A plan with every word deleted says so itself. */
  planShown: boolean;
  starting: boolean;
  trouble: TroubleKind | null;
  bookId: string | null;
  onStart: () => void;
}) {
  const noteId = useId();
  const missing = !cost ? NO_PRICE : hasPlan || planShown ? null : "Write a story plan first";

  return (
    <div className="flex flex-col items-start gap-3">
      {/* It keeps focus while it works, so what is said next is heard from here. */}
      <Button
        size="lg"
        disabled={starting || !cost || !hasPlan}
        focusableWhenDisabled={starting}
        aria-describedby={missing ? noteId : undefined}
        onClick={onStart}
        className="min-h-14 max-w-full py-3 font-display text-xl leading-tight text-balance whitespace-normal data-disabled:opacity-50"
      >
        {starting && <Spinner />}
        {cost ? `Create my story book · ${costWords(cost)}` : "Create my story book"}
      </Button>
      {missing && (
        <p id={noteId} className="text-swi-ink-muted">
          {missing}
        </p>
      )}
      {/* Always there, so a screen reader hears what is put into it. */}
      <p role="status" className={starting ? "text-swi-ink-muted" : "sr-only"}>
        {starting ? "Starting your story book..." : null}
      </p>
      {trouble && <Trouble kind={trouble} bookId={bookId} />}
    </div>
  );
}
