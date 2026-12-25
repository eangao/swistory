import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

const tones = {
  danger: { role: "alert", look: "border-swi-danger bg-swi-surface text-swi-danger" },
  notice: { role: "status", look: "border-swi-accent-border bg-swi-accent-tint text-swi-ink" },
} as const;

// A message in a box: danger interrupts a screen reader, a notice waits its turn.
function Alert({ tone = "danger", className, ...props }: ComponentProps<"div"> & { tone?: keyof typeof tones }) {
  return (
    <div
      data-slot="alert"
      role={tones[tone].role}
      className={cn("rounded-swi-field border-(length:--swi-border-width) px-4 py-3 font-bold", tones[tone].look, className)}
      {...props}
    />
  );
}

export { Alert };
