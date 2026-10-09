import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

interface SpinnerProps {
  label?: string;
}

export function Spinner({ label = "Loading" }: SpinnerProps) {
  return (
    <span role="status" className="inline-flex items-center text-brand">
      <LoaderCircle aria-hidden className="size-5 animate-spin" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

interface SkeletonProps {
  className?: string;
}

// A placeholder shape while data loads; pair it with text or a Spinner for screen readers.
export function Skeleton({ className = "" }: SkeletonProps) {
  return <span aria-hidden className={`block animate-pulse rounded-md bg-line-soft ${className}`} />;
}

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      {icon && <span className="text-muted">{icon}</span>}
      <p className="font-semibold text-balance text-ink">{title}</p>
      {description && <p className="max-w-xs text-sm text-balance text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

interface LoadingLinesProps {
  label?: string;
}

// Placeholder lines while a panel loads, announced as loading.
export function LoadingLines({ label = "Loading" }: LoadingLinesProps) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-4 w-1/3" />
    </div>
  );
}
