import { useId, type Ref } from "react";
import type { StoryKind } from "@swistory/shared/db/values";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import type { OtherVersion } from "@/lib/create-state";
import { Spinner } from "./spinner";
import { TextBox } from "./text-box";

/** The contract's limit. Long, because a passage can be pasted. */
const IDEA_MAX = 2000;

/** The idea, the notices about the Bible's words, and the button that turns it into a plan. */
export function IdeaCard({
  kind,
  idea,
  otherVersion,
  writing,
  boxRef,
  onChange,
  onLeave,
  onWrite,
}: {
  kind: StoryKind;
  idea: string;
  otherVersion: OtherVersion | null;
  writing: boolean;
  boxRef: Ref<HTMLTextAreaElement>;
  onChange: (idea: string) => void;
  onLeave: () => void;
  onWrite: () => void;
}) {
  const id = useId();

  return (
    <Card className="flex flex-col gap-3 p-5">
      <label htmlFor={id} className="font-bold">
        Your idea, in your own words
      </label>
      <TextBox
        id={id}
        ref={boxRef}
        rows={3}
        max={IDEA_MAX}
        value={idea}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onLeave}
        className="bg-swi-surface-soft"
      />
      {kind === "bible" && (
        <p className="text-sm text-swi-ink-muted">
          You can paste a passage from any Bible as an idea. The verses in your book always come from the World English
          Bible or the King James Version. Most other versions need their publisher&apos;s permission.
        </p>
      )}
      {/* Always there, so a screen reader hears what is put into it. The notice itself is then no status. */}
      <div role="status" className={otherVersion ? undefined : "sr-only"}>
        {otherVersion && (
          <Alert tone="notice" role={undefined} className="text-sm wrap-anywhere">
            {`You mentioned the ${otherVersion.name}. swiStories does not offer that version. Verses in this book will come from the ${otherVersion.bible}.`}
          </Alert>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {/* It keeps focus while it works, so what is said next is heard from here. */}
        <Button
          disabled={writing || !idea.trim()}
          focusableWhenDisabled={writing}
          onClick={onWrite}
          className="data-disabled:opacity-50"
        >
          {writing && <Spinner />}
          Write my story plan
        </Button>
        <p className="text-sm text-swi-ink-muted">A short idea is enough. We turn it into a full story plan.</p>
      </div>
    </Card>
  );
}
