import type { FitLabel, Job } from "../store/api/jobsApi";
import type { TargetLevel } from "../store/api/profileApi";

const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const dayAndYear = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/** "today at 2:14 PM", "Oct 1 at 2:30 PM", or "Oct 1, 2025 at 2:30 PM", in the browser's time zone. */
export function formatWhen(iso: string, now = new Date()) {
  const date = new Date(iso);
  if (date.toDateString() === now.toDateString()) return `today at ${time.format(date)}`;
  const dateText = (date.getFullYear() === now.getFullYear() ? day : dayAndYear).format(date);
  return `${dateText} at ${time.format(date)}`;
}

export const targetLevelText: Record<TargetLevel, string> = {
  internship: "Internship",
  entry_level: "Entry level",
  both: "Internship or entry level",
};

// The fit label's words and badge tone.
export const fitBadge: Record<FitLabel, { text: string; tone: "good" | "warn" | "neutral" }> = {
  strong: { text: "Strong fit", tone: "good" },
  good: { text: "Good fit", tone: "good" },
  partial: { text: "Partial fit", tone: "warn" },
  insufficient_evidence: { text: "Not enough evidence", tone: "neutral" },
};

/** "1 note", "2 notes". */
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

const workplaceText: Record<Job["workplace"], string | null> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
  unknown: null,
};

/** "Baltimore, MD · Hybrid", leaving out what the job board didn't say. */
export const jobWhere = (job: Pick<Job, "location" | "workplace">) =>
  [job.location, workplaceText[job.workplace]].filter(Boolean).join(" · ");
