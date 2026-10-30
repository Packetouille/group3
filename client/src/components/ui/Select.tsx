import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";

interface SelectProps<T extends string> extends Omit<ComponentProps<"select">, "value" | "onChange"> {
  label: string;
  // For a filter whose icon and value say enough; the label stays for screen readers and tests.
  hideLabel?: boolean;
  // Shown inside the select, on the left.
  icon?: ReactNode;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

// A native select, so keyboards and phones get their own pickers.
export function Select<T extends string>({
  label,
  hideLabel = false,
  icon,
  options,
  value,
  onChange,
  className = "",
  id: givenId,
  ...select
}: SelectProps<T>) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-semibold text-ink"}>
        {label}
      </label>
      <div className="relative">
        {icon && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">{icon}</span>
        )}
        <select
          {...select}
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value as T)}
          className={`h-10 w-full appearance-none rounded-lg field-sizing-content border border-line bg-white pr-9 text-sm text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-60 ${icon ? "pl-9" : "pl-3"}`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        />
      </div>
    </div>
  );
}
