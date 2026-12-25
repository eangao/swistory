import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

// A native select: the better control on a phone, and it works with no script.
function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "min-h-swi-touch w-full min-w-0 rounded-swi-tile border-(length:--swi-border-width) border-swi-border-strong bg-swi-surface px-3.5 py-2.5 text-base text-swi-ink outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary disabled:opacity-50 aria-invalid:border-swi-danger",
        className,
      )}
      {...props}
    />
  );
}

export { Select };
