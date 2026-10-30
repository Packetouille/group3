import { useRef, useState, type FormEvent, type ToggleEvent } from "react";
import type { JobSearchFilters } from "../store/api/jobsApi";
import { usePopoverUnder } from "./usePopoverUnder";

type LocationFilters = Pick<JobSearchFilters, "location" | "openToRemote">;

/**
 * The location popover's form: a draft of the location and remote filters, taken from `filters` each time it opens,
 * and `submit`, which checks the location, closes the popover, and searches with the draft.
 */
export function useLocationFilter(filters: LocationFilters, onSearch: (changes: LocationFilters) => void) {
  const { anchorRef, onBeforeToggle: place } = usePopoverUnder<HTMLButtonElement>("left");
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(filters);
  const [error, setError] = useState<string>();

  function onBeforeToggle(event: ToggleEvent<HTMLElement>) {
    place(event);
    if (event.newState === "open") {
      setDraft(filters);
      setError(undefined);
    }
  }

  // Once it's open (and visible), the location is ready to type over.
  function onToggle(event: ToggleEvent<HTMLElement>) {
    if (event.newState !== "open") return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const location = draft.location.trim();
    if (!location) {
      setError("Enter a place, like US or Baltimore.");
      return;
    }
    popoverRef.current?.hidePopover();
    onSearch({ location, openToRemote: draft.openToRemote });
  }

  return {
    anchorRef,
    popoverRef,
    inputRef,
    onBeforeToggle,
    onToggle,
    draft,
    error,
    setLocation: (location: string) => setDraft((current) => ({ ...current, location })),
    setOpenToRemote: (openToRemote: boolean) => setDraft((current) => ({ ...current, openToRemote })),
    submit,
  };
}
