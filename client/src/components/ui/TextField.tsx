import { useId, type ComponentProps, type ReactNode } from "react";

interface TextFieldProps extends ComponentProps<"input"> {
  label: string;
  hint?: string;
  // Replaces the hint, and marks the input invalid.
  error?: string;
  // Shown inside the input on the right, like a show-password button.
  trailing?: ReactNode;
}

export function TextField({ label, hint, error, trailing, className = "", id: givenId, ...input }: TextFieldProps) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const note = error ?? hint;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          {...input}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`h-11 w-full rounded-lg border border-line bg-white px-3.5 text-ink placeholder:text-muted aria-invalid:border-bad ${trailing ? "pr-12" : ""}`}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {note && (
        <p id={`${id}-note`} className={`text-xs ${error ? "font-medium text-bad" : "text-muted"}`}>
          {note}
        </p>
      )}
    </div>
  );
}
