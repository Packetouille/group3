import { apiErrorMessage } from "../../store/api/baseApi";

interface NoticeProps {
  // A failed request, shown with its reference like ErrorState; otherwise `message` is a note.
  error?: unknown;
  message?: string;
  action?: string;
  disabled?: boolean;
  // Without one, the notice has no button.
  onAction?: () => void;
}

// A one-line message, usually with an action, above content that stays: a failure, or a note like "changed since".
export function Notice({ error, message, action = "Retry", disabled = false, onAction }: NoticeProps) {
  const failure = error ? apiErrorMessage(error) : undefined;
  return (
    <div
      role={failure ? "alert" : undefined}
      className={`mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg px-3 py-2 text-sm ${failure ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn"}`}
    >
      <span>
        {failure?.message ?? message}
        {failure?.requestId && <span className="block text-xs opacity-80">Reference: {failure.requestId}</span>}
      </span>
      {onAction && (
        <button
          type="button"
          disabled={disabled}
          onClick={onAction}
          className="font-semibold underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
        >
          {action}
        </button>
      )}
    </div>
  );
}
