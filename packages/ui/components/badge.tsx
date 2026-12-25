import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

// The small pill on a book card. Its words carry the meaning; the tone only helps.
const badgeVariants = cva("inline-flex items-center rounded-swi-pill px-3 py-1.5 text-sm font-bold", {
  variants: {
    tone: {
      neutral: "bg-swi-track text-swi-ink",
      success: "bg-swi-success-tint text-swi-success",
      warning: "bg-swi-accent-tint text-swi-warning-ink",
      accent: "bg-swi-accent-soft text-swi-accent-ink",
    },
  },
  defaultVariants: { tone: "neutral" },
});

function Badge({ className, tone, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export { Badge };
