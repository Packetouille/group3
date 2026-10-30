import type { FitLabel, Job, Requirement, ResumeEvidence } from "../store/api/jobsApi";
import type { TargetLevel } from "../store/api/profileApi";
import type { ResumeDocument } from "../store/api/resumeApi";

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

// The order comparisons list requirements in, and each kind's words and badge tone.
export const assessments = ["demonstrated", "missing", "unverified"] as const;
export const assessmentBadge: Record<Requirement["assessment"], { text: string; tone: "good" | "bad" | "warn" }> = {
  demonstrated: { text: "Demonstrated", tone: "good" },
  missing: { text: "Missing", tone: "bad" },
  unverified: { text: "Unverified", tone: "warn" },
};

const sectionText: Record<keyof ResumeDocument, string> = {
  contact: "Contact",
  education: "Education",
  coursework: "Coursework",
  skills: "Skills",
  projects: "Projects",
  experience: "Experience",
};

// Fields that aren't already part of an item's name.
const fieldText: Record<string, string> = {
  technologies: "Technologies",
  context: "Context",
  location: "Location",
  startMonth: "Start date",
  endMonth: "End date",
};

function itemName(resume: ResumeDocument, section: keyof ResumeDocument, itemId: string | undefined) {
  if (section === "contact") return undefined;
  if (section === "education") {
    const education = resume.education.find((item) => item.id === itemId);
    return education && ([education.degree, education.major].filter(Boolean).join(" ") || education.school);
  }
  if (section === "experience") {
    const experience = resume.experience.find((item) => item.id === itemId);
    return experience && [experience.title, experience.organization].filter(Boolean).join(", ");
  }
  return resume[section].find((item) => item.id === itemId)?.name;
}

/** Where a resume shows a requirement: "Projects → Campus Inventory Tracker → Technologies". */
export function evidencePath({ section, itemId, bulletId, field, quote }: ResumeEvidence, resume: ResumeDocument) {
  const name = itemName(resume, section, itemId);
  // An item that isn't in the resume gets the section alone.
  const found = section === "contact" || name !== undefined;
  const detail = bulletId ? `“${quote}”` : field && fieldText[field];
  return [sectionText[section], name, found && detail].filter(Boolean).join(" → ");
}

/** Each place a resume shows a requirement, once: two fields of one item can read the same. */
export const evidencePaths = (evidence: ResumeEvidence[], resume: ResumeDocument) => [
  ...new Set(evidence.map((piece) => evidencePath(piece, resume))),
];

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
