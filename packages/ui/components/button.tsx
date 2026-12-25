import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils";

// shadcn base-nova's button on @base-ui/react, in the mock's look: a pill, bold, never smaller
// than a finger (--swi-touch). Selected and focused states use an outline, not colour alone.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-swi-pill border-(length:--swi-border-width) border-transparent font-bold whitespace-nowrap transition-colors outline-none select-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: "bg-swi-primary text-swi-primary-fg hover:bg-swi-primary-hover",
        outline: "border-swi-primary bg-swi-surface text-swi-primary hover:bg-swi-ground",
        ghost: "text-swi-primary hover:bg-swi-track",
        accent: "border-swi-accent-border bg-swi-accent text-swi-ink hover:bg-swi-accent-soft",
      },
      size: {
        sm: "min-h-swi-touch px-4 text-sm",
        default: "min-h-swi-touch px-6 text-base",
        lg: "min-h-13 px-7 text-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };
