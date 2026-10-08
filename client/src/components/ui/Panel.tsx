import { useId, type ReactNode } from "react";

interface PanelProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  // Shown on the right of the header, like a status or a link.
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Panel({ title, description, icon, action, children, className = "" }: PanelProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={`rounded-2xl border border-line-soft bg-white shadow-xs ${className}`}
    >
      <header className="flex items-center justify-between gap-4 border-b border-line-soft px-6 py-5">
        <div className="min-w-0">
          <h2 id={titleId} className="flex items-center gap-2 text-lg font-semibold tracking-tight text-ink">
            {icon}
            {title}
          </h2>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {action}
      </header>
      <div className="p-6">{children}</div>
    </section>
  );
}
