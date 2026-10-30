import { Briefcase, ChevronDown, Globe, RefreshCw } from "lucide-react";
import { useId } from "react";
import type { JobSearch } from "../../../hooks/useJobSearch";
import { useLocationFilter } from "../../../hooks/useLocationFilter";
import type { TargetLevel } from "../../../store/api/profileApi";
import { targetLevelText } from "../../../utils/format";
import { Button, IconButton } from "../../ui/Button";
import { Select } from "../../ui/Select";
import { TextField } from "../../ui/TextField";

const levels = (Object.keys(targetLevelText) as TargetLevel[]).map((value) => ({
  value,
  label: targetLevelText[value],
}));

interface JobFiltersProps {
  search: JobSearch;
  // A search or a comparison is running.
  disabled: boolean;
}

// Each change searches at once; the location searches when its popover's form is sent.
export function JobFilters({ search, disabled }: JobFiltersProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Select
        label="Role level"
        hideLabel
        icon={<Briefcase aria-hidden className="size-4" />}
        options={levels}
        value={search.filters.roleLevel}
        disabled={disabled}
        onChange={(roleLevel) => void search.search({ roleLevel })}
      />
      <LocationFilter search={search} disabled={disabled} />
      <IconButton
        label="Search again"
        disabled={disabled}
        onClick={() => void search.search()}
        className="ml-auto disabled:cursor-not-allowed disabled:opacity-60"
      >
        <RefreshCw aria-hidden className={`size-4 ${search.searching ? "animate-spin" : ""}`} />
      </IconButton>
    </div>
  );
}

function LocationFilter({ search, disabled }: JobFiltersProps) {
  const popoverId = useId();
  const {
    anchorRef,
    popoverRef,
    inputRef,
    onBeforeToggle,
    onToggle,
    draft,
    error,
    setLocation,
    setOpenToRemote,
    submit,
  } = useLocationFilter(search.filters, (changes) => void search.search(changes));
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        popoverTarget={popoverId}
        disabled={disabled}
        className="flex h-10 max-w-full min-w-0 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Globe aria-hidden className="size-4 shrink-0 text-muted" />
        <span className="truncate">
          {search.filters.location}
          {search.filters.openToRemote && " + Remote"}
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
      </button>
      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        onBeforeToggle={onBeforeToggle}
        onToggle={onToggle}
        className="fixed inset-auto m-0 w-80 max-w-[calc(100vw-1rem)] rounded-xl border border-line-soft bg-white p-4 shadow-lg"
      >
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <TextField
            ref={inputRef}
            label="Location"
            hint="A city, a state, or US. “Baltimore” finds more than “Baltimore, MD”."
            error={error}
            value={draft.location}
            maxLength={100}
            onChange={(event) => setLocation(event.target.value)}
          />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={draft.openToRemote}
              onChange={(event) => setOpenToRemote(event.target.checked)}
              className="size-4 cursor-pointer accent-brand"
            />
            Include remote jobs
          </label>
          <Button type="submit" disabled={disabled}>
            Search
          </Button>
        </form>
      </div>
    </>
  );
}
