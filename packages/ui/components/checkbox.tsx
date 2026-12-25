import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Check } from "lucide-react";
import { cn } from "../lib/utils";

// The root is the finger-sized target; the box you see sits inside it. In a form it submits its
// name as "on" while ticked, like a native checkbox.
function Checkbox({ className, ...props }: Omit<CheckboxPrimitive.Root.Props, "className"> & { className?: string }) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "group/checkbox inline-flex size-swi-touch shrink-0 cursor-pointer items-center justify-center rounded-swi-chip outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-swi-primary data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="flex size-6 items-center justify-center rounded-swi-chip border-(length:--swi-border-width) border-swi-border-strong bg-swi-surface group-aria-invalid/checkbox:border-swi-danger group-data-checked/checkbox:border-swi-primary group-data-checked/checkbox:bg-swi-primary">
        <CheckboxPrimitive.Indicator className="text-swi-primary-fg">
          <Check aria-hidden="true" className="size-4" strokeWidth={3} />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
