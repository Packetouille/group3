import { X } from "lucide-react";
import { useId, type ReactNode, type Ref } from "react";
import { IconButton } from "./Button";

interface DialogProps {
  ref: Ref<HTMLDialogElement>;
  // A short line above the title.
  eyebrow?: ReactNode;
  title: string;
  description?: ReactNode;
  // A bar under the body, for sources and notes.
  footer?: ReactNode;
  // For two columns: a wider dialog whose body leaves the padding to them.
  wide?: boolean;
  children: ReactNode;
}

// A native modal dialog, opened with useDialog. Escape, the X, and a click outside (where supported) close it.
export function Dialog({ ref, eyebrow, title, description, footer, wide = false, children }: DialogProps) {
  const titleId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      closedby="any"
      tabIndex={-1}
      className={`m-auto outline-none max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col rounded-2xl bg-white text-ink shadow-xl backdrop:bg-ink/40 backdrop:backdrop-blur-xs open:flex motion-safe:transition-opacity motion-safe:starting:open:opacity-0 ${wide ? "max-w-5xl" : "max-w-3xl"}`}
    >
      <header className="flex items-start justify-between gap-4 border-b border-line-soft px-6 pt-6 pb-5 sm:px-8">
        <div className="min-w-0">
          {eyebrow && (
            <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-brand uppercase">
              {eyebrow}
            </p>
          )}
          <h2 id={titleId} className="mt-2 text-2xl font-semibold tracking-tight text-balance">
            {title}
          </h2>
          {description && <p className="mt-2 text-muted">{description}</p>}
        </div>
        <form method="dialog">
          <IconButton type="submit" label="Close">
            <X aria-hidden className="size-5" />
          </IconButton>
        </form>
      </header>
      <div className={`min-h-0 flex-1 overflow-y-auto ${wide ? "" : "px-6 py-6 sm:px-8"}`}>{children}</div>
      {footer && (
        <footer className="border-t border-line-soft bg-canvas px-6 py-4 text-sm text-muted sm:px-8">{footer}</footer>
      )}
    </dialog>
  );
}
