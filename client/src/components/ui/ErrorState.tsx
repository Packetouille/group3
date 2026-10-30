import { apiErrorMessage } from "../../store/api/baseApi";
import { Button } from "./Button";

interface ErrorStateProps {
  // The failed query's error.
  error: unknown;
  onRetry?: () => void;
  // Retry waits, like other actions, while something else runs.
  retryDisabled?: boolean;
}

export function ErrorState({ error, onRetry, retryDisabled = false }: ErrorStateProps) {
  const { message, requestId } = apiErrorMessage(error);
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <p className="font-semibold text-ink">{message}</p>
      {requestId && <p className="text-xs text-muted">Reference: {requestId}</p>}
      {onRetry && (
        <Button variant="secondary" disabled={retryDisabled} onClick={onRetry} className="mt-2">
          Retry
        </Button>
      )}
    </div>
  );
}
