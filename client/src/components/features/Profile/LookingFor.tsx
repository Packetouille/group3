import { Pencil, Plus } from "lucide-react";
import { useId } from "react";
import { useLookingFor } from "../../../hooks/useLookingFor";
import type { Profile } from "../../../store/api/profileApi";
import { targetLevelOptions, targetLevelText } from "../../../utils/format";
import { Button } from "../../ui/Button";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { TextField } from "../../ui/TextField";

interface LookingForProps {
  profile: Profile;
}

// The header's target role and level, which job search ranks by; the button opens a form to change them.
export function LookingFor({ profile }: LookingForProps) {
  const popoverId = useId();
  const {
    anchorRef,
    popoverRef,
    inputRef,
    onBeforeToggle,
    onToggle,
    draft,
    error,
    saving,
    saveError,
    setTargetRole,
    setTargetLevel,
    setOpenToRemote,
    submit,
  } = useLookingFor(profile);
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        popoverTarget={popoverId}
        className="-mx-3 flex items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white lg:text-right"
      >
        {profile.targetRole ? (
          <>
            <span>
              <span className="block text-sm text-muted">Looking for</span>{" "}
              <span className="block font-semibold wrap-anywhere text-ink">
                {profile.targetRole} · {targetLevelText[profile.targetLevel]}
              </span>
            </span>
            <Pencil aria-hidden className="size-4 shrink-0 text-muted" />
          </>
        ) : (
          <span className="flex items-center gap-2 font-semibold text-brand">
            <Plus aria-hidden className="size-4" />
            Add what you’re looking for
          </span>
        )}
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
          <p className="font-semibold text-ink">What you’re looking for</p>
          <TextField
            ref={inputRef}
            label="Target role"
            placeholder="Software engineering"
            hint="Openings whose titles name it come first in your next search."
            error={error}
            value={draft.targetRole}
            readOnly={saving}
            maxLength={100}
            onChange={(event) => setTargetRole(event.target.value)}
          />
          <Select
            label="Level"
            options={targetLevelOptions}
            value={draft.targetLevel}
            disabled={saving}
            onChange={setTargetLevel}
          />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={draft.openToRemote}
              disabled={saving}
              onChange={(event) => setOpenToRemote(event.target.checked)}
              className="size-4 cursor-pointer accent-brand"
            />
            Open to remote jobs
          </label>
          {saveError && <Notice error={saveError} />}
          <Button type="submit" busy={saving}>
            Save
          </Button>
        </form>
      </div>
    </>
  );
}
