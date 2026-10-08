import { apiErrorMessage } from "../../store/api/baseApi";
import { Button } from "./Button";

interface ErrorStateProps {
  // The failed query's error.
  error: unknown;
  onRetry?: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const { message, requestId } = apiErrorMessage(error);
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <p className="font-semibold text-ink">{message}</p>
      {requestId && <p className="text-xs text-muted">Reference: {requestId}</p>}
      {onRetry && (
        <Button variant="secondary" onClick={onRetry} className="mt-2">
          Retry
        </Button>
      )}
    </div>
  );
}
