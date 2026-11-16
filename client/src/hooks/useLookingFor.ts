import { useRef, useState, type FormEvent, type ToggleEvent } from "react";
import { useGetMeQuery, useUpdateProfileMutation, type Profile, type TargetLevel } from "../store/api/profileApi";
import { usePopoverUnder } from "./usePopoverUnder";

const fromProfile = ({ targetRole, targetLevel, openToRemote }: Profile) => ({
  targetRole: targetRole ?? "",
  targetLevel,
  openToRemote,
});

/**
 * The header's "Looking for" popover: a draft of the target role, level, and remote, taken from the profile each time
 * it opens, and `submit`, which checks the role, saves the draft, and closes the popover.
 */
export function useLookingFor(profile: Profile) {
  const { anchorRef, onBeforeToggle: place } = usePopoverUnder<HTMLButtonElement>("left");
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const open = useRef(false);
  const me = useGetMeQuery();
  const [updateProfile, saving] = useUpdateProfileMutation();
  const [draft, setDraft] = useState(() => fromProfile(profile));
  const [error, setError] = useState<string>();
  // A save reaches `profile` with the profile's refetch; until then, the draft is newer than the profile.
  const refreshing = saving.isSuccess && !me.isError && (me.fulfilledTimeStamp ?? 0) < (saving.fulfilledTimeStamp ?? 0);

  function onBeforeToggle(event: ToggleEvent<HTMLElement>) {
    place(event);
    // Reopened during a save, or before the header caught up, it keeps what's being saved.
    if (event.newState !== "open" || saving.isLoading || refreshing) return;
    setDraft(fromProfile(profile));
    setError(undefined);
    saving.reset();
  }

  // Once it's open (and visible), the role is ready to type over.
  function onToggle(event: ToggleEvent<HTMLElement>) {
    open.current = event.newState === "open";
    if (!open.current) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetRole = draft.targetRole.trim();
    if (!targetRole) return setError("Enter a role, like Software engineering.");
    // The server keeps the first time onboarding was completed.
    const result = await updateProfile({ ...draft, targetRole, onboardingComplete: true });
    // Closed meanwhile, it's left alone, with focus where the person put it.
    if ("error" in result || !open.current) return;
    popoverRef.current?.hidePopover();
    // The busy Save button lost focus; it goes back to the button that opened the form.
    anchorRef.current?.focus();
  }

  return {
    anchorRef,
    popoverRef,
    inputRef,
    onBeforeToggle,
    onToggle,
    draft,
    error,
    saving: saving.isLoading,
    saveError: saving.isError ? saving.error : undefined,
    setTargetRole: (targetRole: string) => {
      setDraft((current) => ({ ...current, targetRole }));
      setError(undefined);
    },
    setTargetLevel: (targetLevel: TargetLevel) => setDraft((current) => ({ ...current, targetLevel })),
    setOpenToRemote: (openToRemote: boolean) => setDraft((current) => ({ ...current, openToRemote })),
    submit,
  };
}
