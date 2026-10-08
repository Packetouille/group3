import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { dismissToast, type Toast } from "../../store/slices/toastsSlice";

export const toastDuration = 6000;

// Always mounted, so screen readers announce each toast added to it.
export function Toaster() {
  const toasts = useAppSelector((state) => state.toasts.items);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <ToastMessage key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

interface ToastMessageProps {
  toast: Toast;
}

function ToastMessage({ toast }: ToastMessageProps) {
  const dispatch = useAppDispatch();
  // Waits while the pointer or focus is on the toast, so it can be read and dismissed.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => dispatch(dismissToast(toast.id)), toastDuration);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id, paused]);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl bg-ink py-2 pr-2 pl-4 text-sm text-white shadow-lg"
    >
      <p className="flex-1">{toast.message}</p>
      <button
        type="button"
        aria-label="Dismiss"
        title="Dismiss"
        onClick={() => dispatch(dismissToast(toast.id))}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-white"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
