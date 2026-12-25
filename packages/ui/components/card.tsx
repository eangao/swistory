import type { ComponentProps, ElementType } from "react";
import { cn } from "../lib/utils";

// The mock's white panel.
function Card({ as = "div", className, ...props }: ComponentProps<"div"> & { as?: "div" | "section" | "li" }) {
  // Cast, or TypeScript narrows the name back to the three tags and their refs clash.
  const Element = as as ElementType;

  return (
    <Element
      data-slot="card"
      className={cn("rounded-swi-card border-(length:--swi-border-width) border-swi-border bg-swi-surface p-6", className)}
      {...props}
    />
  );
}

export { Card };
