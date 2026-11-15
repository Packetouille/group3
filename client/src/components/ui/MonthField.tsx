import { useState } from "react";
import { Select } from "./Select";

const monthOptions = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(
  (label, index) => ({ value: String(index + 1).padStart(2, "0"), label })
);
const thisYear = new Date().getFullYear();
// Newest first, with a few years ahead for an expected end.
const years = Array.from({ length: 57 }, (_, index) => String(thisYear + 6 - index));

interface MonthFieldProps {
  label: string;
  // "YYYY-MM", or null for no date.
  value: string | null;
  onChange: (value: string | null) => void;
}

// A month select and a year select: Safari and Firefox have no month input.
export function MonthField({ label, value, onChange }: MonthFieldProps) {
  // A month without a year, or a year without a month, waits here; the date is null until both are picked.
  const [partial, setPartial] = useState<{ month: string; year: string }>();
  // A half date saves as null, so a date that arrives later (Load the latest) replaces it.
  const half = value === null ? partial : undefined;
  const month = half?.month ?? value?.slice(5, 7) ?? "";
  const year = half?.year ?? value?.slice(0, 4) ?? "";
  const yearOptions = (year && !years.includes(year) ? [...years, year] : years).map((y) => ({ value: y, label: y }));

  function pick(next: { month: string; year: string }) {
    setPartial(Boolean(next.month) === Boolean(next.year) ? undefined : next);
    onChange(next.month && next.year ? `${next.year}-${next.month}` : null);
  }

  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-ink">{label}</legend>
      <div className="mt-1.5 flex gap-2">
        <Select
          className="flex-1"
          label="Month"
          hideLabel
          value={month}
          options={[{ value: "", label: "Month" }, ...monthOptions]}
          onChange={(picked) => pick({ month: picked, year })}
        />
        <Select
          className="flex-1"
          label="Year"
          hideLabel
          value={year}
          options={[{ value: "", label: "Year" }, ...yearOptions]}
          onChange={(picked) => pick({ month, year: picked })}
        />
      </div>
    </fieldset>
  );
}
