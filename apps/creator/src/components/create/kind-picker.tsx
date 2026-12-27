import type { StoryKind } from "@swistory/shared/db/values";
import { cn } from "@swistory/ui/lib/utils";

const KINDS: readonly { kind: StoryKind; name: string; description: string }[] = [
  { kind: "bible", name: "Bible story", description: "A story from the Bible, retold for children." },
  { kind: "character", name: "Character-building story", description: "A new story that teaches a good value." },
];

export function KindPicker({ kind: chosen, onChoose }: { kind: StoryKind; onChoose: (kind: StoryKind) => void }) {
  return (
    <div role="group" aria-label="Kind of story" className="grid gap-3 sm:grid-cols-2">
      {KINDS.map(({ kind, name, description }) => (
        <button
          key={kind}
          type="button"
          aria-pressed={kind === chosen}
          onClick={() => onChoose(kind)}
          className={cn(
            "flex min-h-swi-touch cursor-pointer flex-col gap-0.5 rounded-swi-field border-(length:--swi-border-width) border-swi-border bg-swi-surface px-4 py-3.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-swi-primary focus-visible:outline-solid disabled:cursor-default disabled:opacity-50",
            kind === chosen && "border-swi-primary ring-1 ring-swi-primary",
          )}
        >
          <span className="font-display text-xl leading-tight font-bold">{name}</span>{" "}
          <span className="text-sm text-swi-ink-muted">{description}</span>
        </button>
      ))}
    </div>
  );
}
