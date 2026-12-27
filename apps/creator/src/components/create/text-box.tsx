import { useId, type ComponentProps } from "react";
import { cn } from "@swistory/ui/lib/utils";

/** The count shows this close to the limit. */
const NEAR = 200;
const spoken = (count: number) => count.toLocaleString("en-US");

/** Input's look on a box of several lines, with a count near its limit. */
export function TextBox({
  value,
  max,
  className,
  "aria-describedby": describedBy,
  ...props
}: Omit<ComponentProps<"textarea">, "value" | "maxLength"> & { value: string; max: number }) {
  const countId = useId();
  const counted = value.length >= max - NEAR;

  return (
    <>
      <textarea
        value={value}
        maxLength={max}
        aria-describedby={[describedBy, counted && countId].filter(Boolean).join(" ") || undefined}
        className={cn(
          "min-h-swi-touch w-full min-w-0 resize-y rounded-swi-field border-(length:--swi-border-width) border-swi-border-strong bg-swi-surface px-4 py-3 text-lg leading-normal text-swi-ink outline-none placeholder:text-swi-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid disabled:opacity-50 aria-invalid:border-swi-danger",
          className,
        )}
        {...props}
      />
      {counted && (
        <p id={countId} className="self-end text-sm text-swi-ink-muted">
          {spoken(value.length)} of {spoken(max)}
        </p>
      )}
    </>
  );
}
