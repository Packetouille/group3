interface LogoProps {
  className?: string;
}

// The mark from docs/approved_designs/assets/resumeiq-mark.svg, plus the wordmark.
export function Logo({ className = "" }: LogoProps) {
  return (
    <span className={`flex items-center gap-2 text-xl font-semibold tracking-tight text-ink ${className}`}>
      <svg viewBox="0 0 64 64" fill="currentColor" aria-hidden className="size-7 text-brand">
        <path d="M8 56V8h23c13.255 0 24 10.745 24 24a23.925 23.925 0 0 1-7.03 16.97l-7.778-7.778A13 13 0 0 0 31 19H19v37H8Z" />
        <path d="M24 34h14l22 22H46L24 34Z" />
      </svg>
      ResumeIQ
    </span>
  );
}
