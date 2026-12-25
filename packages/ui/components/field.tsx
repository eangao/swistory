import { useId, type ReactNode } from "react";
import { cn } from "../lib/utils";

type FieldIds = { id: string; describedBy: string | undefined; invalid: boolean };

// A label, a hint, one control, and its error. No "use client": useId works in a server component,
// which may pass the function child only because Field stays on the server with it.
function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: (ids: FieldIds) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div data-slot="field" className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      {hintId && (
        <p id={hintId} className="text-sm text-swi-ink-muted">
          {hint}
        </p>
      )}
      {children({ id, describedBy, invalid: Boolean(errorId) })}
      {errorId && (
        <p id={errorId} role="alert" className="text-sm font-bold text-swi-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export { Field };
