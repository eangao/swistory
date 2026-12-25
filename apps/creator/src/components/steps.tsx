import { Check } from "lucide-react";
import { cn } from "@swistory/ui/lib/utils";

const STEPS = [
  { id: "idea", name: "Idea" },
  { id: "review", name: "Review" },
  { id: "read", name: "Read" },
  { id: "share", name: "Share" },
] as const;

export type Step = (typeof STEPS)[number]["id"];

// Where a book is on its way. Not links yet. A phone shows the numbers; the names stay readable
// to a screen reader.
export function Steps({ step, className }: { step: Step; className?: string }) {
  const at = STEPS.findIndex((each) => each.id === step);

  return (
    <ol aria-label="Steps" className={cn("flex items-center justify-center gap-2", className)}>
      {STEPS.map(({ id, name }, index) => (
        <li key={id} aria-current={index === at ? "step" : undefined} className="flex min-h-swi-touch items-center gap-2">
          {index > 0 && <span aria-hidden="true" className="h-0.5 w-4 bg-swi-border-strong sm:w-6" />}
          <span
            className={cn(
              "flex size-9 items-center justify-center rounded-full border-(length:--swi-border-width) font-bold",
              index < at && "border-swi-success bg-swi-success-tint text-swi-success",
              index === at && "border-swi-primary bg-swi-primary text-swi-primary-fg",
              index > at && "border-swi-border-strong bg-swi-surface text-swi-ink-muted",
            )}
          >
            {index < at ? <Check aria-hidden="true" className="size-5" /> : index + 1}
          </span>
          <span className={cn("sr-only sm:not-sr-only", index === at ? "font-bold" : "text-swi-ink-muted")}>{name}</span>
          {index < at && <span className="sr-only">done</span>}
        </li>
      ))}
    </ol>
  );
}
