import { useId, type ComponentProps } from "react";

interface TextFieldProps extends ComponentProps<"input"> {
  label: string;
  hint?: string;
  // Replaces the hint, and marks the input invalid.
  error?: string;
}

export function TextField({ label, hint, error, className = "", id: givenId, ...input }: TextFieldProps) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const note = error ?? hint;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <input
        {...input}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        className="h-11 rounded-lg border border-line bg-white px-3.5 text-ink placeholder:text-muted aria-invalid:border-bad"
      />
      {note && (
        <p id={`${id}-note`} className={`text-xs ${error ? "font-medium text-bad" : "text-muted"}`}>
          {note}
        </p>
      )}
    </div>
  );
}
