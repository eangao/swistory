import { useRef } from "react";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Trouble } from "./trouble";
import type { SaveState } from "./use-draft-saver";

const QUIET: Partial<Record<SaveState, string>> = { saving: "Saving...", saved: "Saved" };

/** How the saving goes. Quiet while there is no plan to save, but a save that failed is always said. */
export function SavedLine({
  state,
  bookId,
  hasPlan,
  onRetry,
}: {
  state: SaveState;
  bookId: string | null;
  hasPlan: boolean;
  onRetry: () => void;
}) {
  const line = useRef<HTMLParagraphElement>(null);
  const words = hasPlan ? QUIET[state] : undefined;

  return (
    <>
      {/* Always there, so a screen reader hears what is put into it. */}
      <p
        ref={line}
        role="status"
        tabIndex={-1}
        className={words ? "-mt-4 px-5 text-sm font-bold text-swi-ink-muted outline-none" : "sr-only"}
      >
        {words}
      </p>
      {state === "failed" && (
        <div className="flex flex-wrap items-center gap-3">
          <Alert>Could not save. Try again.</Alert>
          <Button
            variant="outline"
            onClick={() => {
              // This button goes away, and focus would go with it.
              line.current?.focus();
              onRetry();
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {(state === "gone" || state === "started" || state === "no_passage") && <Trouble kind={state} bookId={bookId} />}
    </>
  );
}
