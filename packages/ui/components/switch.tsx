import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "../lib/utils";

// The root is the finger-sized target; the track sits inside it. The thumb's place says on or off,
// so the two do not differ by colour alone.
function Switch({ className, ...props }: Omit<SwitchPrimitive.Root.Props, "className"> & { className?: string }) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "group/switch inline-flex min-h-swi-touch min-w-14 shrink-0 cursor-pointer items-center justify-center rounded-swi-pill outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-swi-primary data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="flex h-7 w-12 items-center rounded-swi-pill border-(length:--swi-border-width) border-swi-border-strong bg-swi-surface px-0.5 transition-colors group-data-checked/switch:border-swi-primary group-data-checked/switch:bg-swi-primary">
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="block size-5 rounded-swi-pill bg-swi-ink-muted transition-transform data-checked:translate-x-5 data-checked:bg-swi-primary-fg"
        />
      </span>
    </SwitchPrimitive.Root>
  );
}

export { Switch };
