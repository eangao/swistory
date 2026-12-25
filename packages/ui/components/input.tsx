import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

// The mock's text field: a soft box, large text, the danger border when aria-invalid.
function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn(
        "min-h-swi-touch w-full min-w-0 rounded-swi-field border-(length:--swi-border-width) border-swi-border-strong bg-swi-surface px-4 py-3 text-lg text-swi-ink outline-none placeholder:text-swi-ink-muted focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary disabled:opacity-50 aria-invalid:border-swi-danger",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
