import { useId, type ComponentProps } from "react";

interface TextAreaProps extends ComponentProps<"textarea"> {
  label: string;
  // For a box whose panel or placeholder says enough; the label stays for screen readers and tests.
  hideLabel?: boolean;
  hint?: string;
  // Replaces the hint, and marks the box invalid.
  error?: string;
}

// Grows with its text where the browser supports it; elsewhere it shows `rows` lines.
export function TextArea({
  label,
  hideLabel = false,
  hint,
  error,
  rows = 4,
  className = "",
  id: givenId,
  ...textarea
}: TextAreaProps) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const note = error ?? hint;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-semibold text-ink"}>
        {label}
      </label>
      <textarea
        {...textarea}
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        className="max-h-80 min-h-28 w-full rounded-lg field-sizing-content border border-line bg-white px-3.5 py-3 leading-relaxed text-ink placeholder:text-muted read-only:bg-canvas aria-invalid:border-bad"
      />
      {note && (
        <p id={`${id}-note`} className={`text-xs ${error ? "font-medium text-bad" : "text-muted"}`}>
          {note}
        </p>
      )}
    </div>
  );
}
