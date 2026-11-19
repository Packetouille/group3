import type { FitLabel, Job, Requirement, ResumeEvidence } from "../store/api/jobsApi";
import type { NoteCategory } from "../store/api/notesApi";
import type { TargetLevel } from "../store/api/profileApi";
import type { Bullet, ResumeDocument } from "../store/api/resumeApi";
import type { SuggestionChange } from "../store/api/suggestionsApi";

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

export const targetLevelOptions = (Object.keys(targetLevelText) as TargetLevel[]).map((value) => ({
  value,
  label: targetLevelText[value],
}));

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

export const sectionText: Record<keyof ResumeDocument, string> = {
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

const workplaceText: Record<Job["workplace"], string | null> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
  unknown: null,
};

/** "Baltimore, MD · Hybrid", leaving out what the job board didn't say. */
export const jobWhere = (job: Pick<Job, "location" | "workplace">) =>
  [job.location, workplaceText[job.workplace]].filter(Boolean).join(" · ");

export const noteKinds: Record<NoteCategory, string> = {
  project: "Project",
  course: "Course",
  work: "Work",
  other: "Other",
};

export const noteKindOptions = (Object.keys(noteKinds) as NoteCategory[]).map((value) => ({
  value,
  label: noteKinds[value],
}));

// Every text field a suggestion can change.
const changedFieldText: Record<string, string> = {
  ...fieldText,
  name: "Name",
  title: "Title",
  organization: "Organization",
  school: "School",
  degree: "Degree",
  major: "Major",
};

export type ListSection = Exclude<keyof ResumeDocument, "contact">;
// What one entry of a list is called: "Add a school", "Add project".
export const newItemText: Record<ListSection, string> = {
  education: "school",
  coursework: "course",
  skills: "skill",
  projects: "project",
  experience: "job",
};

/** What a suggestion does: "Rewrite a bullet", "Update the context", "Add a skill". */
export function changeText(change: SuggestionChange) {
  switch (change.operation) {
    case "replace_bullet":
      return "Rewrite a bullet";
    case "append_bullet":
      return "Add a bullet";
    case "set_field":
      return `Update the ${(changedFieldText[change.target.field] ?? change.target.field).toLowerCase()}`;
    case "add_item":
      return `Add a ${newItemText[change.target.section]}`;
  }
}

/** Where a suggestion changes the resume: ["Projects", "Campus Inventory Tracker", "Bullet 1"]. */
export function changePlace(change: SuggestionChange, resume: ResumeDocument): string[] {
  const section = sectionText[change.target.section];
  if (change.operation === "add_item") return [section, `New ${newItemText[change.target.section]}`];
  if (change.target.section === "contact")
    return [section, changedFieldText[change.target.field] ?? change.target.field];
  const name = itemName(resume, change.target.section, change.target.itemId);
  // An item that isn't in the resume anymore gets the section alone.
  if (name === undefined) return [section];
  let detail: string | undefined;
  if (change.operation === "set_field") detail = changedFieldText[change.target.field] ?? change.target.field;
  else if (change.operation === "append_bullet") detail = "New bullet";
  else {
    const { bullets } = resume[change.target.section].find((item) => item.id === change.target.itemId)!;
    const index = bullets.findIndex((bullet) => bullet.id === change.target.bulletId);
    detail = index < 0 ? undefined : `Bullet ${index + 1}`;
  }
  return [section, name, detail].filter((part): part is string => !!part);
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** The text a suggestion replaces (null for an addition) and the text it proposes. */
export function changeTexts(change: SuggestionChange): { current: string | null; proposed: string } {
  switch (change.operation) {
    case "replace_bullet":
      return { current: change.beforeValue, proposed: change.proposedValue };
    case "append_bullet":
      return { current: null, proposed: change.proposedValue.text };
    case "set_field":
      return { current: text(change.beforeValue) || null, proposed: text(change.proposedValue) };
    case "add_item":
      return { current: null, proposed: text((change.proposedValue as { name?: unknown } | null)?.name) };
  }
}

/** Whether the person can accept their own wording: an added item has more than one field, except a skill or course. */
export const canEdit = (change: SuggestionChange) =>
  change.operation !== "add_item" || change.target.section === "skills" || change.target.section === "coursework";

const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Read from the text, so no time zone moves "2026-08" into July.
const monthText = (value: string) => `${monthNames[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`;

/**
 * "Aug – Sep 2026", "Jun 2025 – Jan 2026", "Aug 2025 – Present", or "Expected May 2027"; "" without dates.
 * `until` is "present" for something ongoing, or "expected" for a degree in progress.
 */
export function monthRange(start: string | null, end: string | null, until?: "present" | "expected") {
  if (until === "expected" && end) return `Expected ${monthText(end)}`;
  const last = until ? "Present" : end && monthText(end);
  if (!start) return last || "";
  if (!last) return monthText(start);
  if (end && !until && start.slice(0, 4) === end.slice(0, 4)) {
    return start === end ? monthText(start) : `${monthNames[Number(start.slice(5, 7)) - 1]} – ${monthText(end)}`;
  }
  return `${monthText(start)} – ${last}`;
}

/** A link as a resume shows it: "example.com/alex-rivera" from "https://www.example.com/alex-rivera/". */
export const linkText = (url: string) =>
  url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "");

const filled = (value: string) => value.trim() !== "";
const filledBullets = (bullets: Bullet[]) => bullets.filter((bullet) => filled(bullet.text));

/** The resume as it prints, with blank links, bullets, and entries left out; null if nothing is left. */
export function printedResume(resume: ResumeDocument): ResumeDocument | null {
  const { contact } = resume;
  const printed: ResumeDocument = {
    contact: { ...contact, links: contact.links.filter((link) => filled(link.url)) },
    education: resume.education.filter((item) => [item.school, item.degree, item.major].some(filled)),
    coursework: resume.coursework.filter((item) => filled(item.name)),
    skills: resume.skills.filter((item) => filled(item.name)),
    projects: resume.projects
      .map((item) => ({
        ...item,
        technologies: item.technologies.filter(filled),
        bullets: filledBullets(item.bullets),
      }))
      .filter(
        (item) => [item.name, item.context, item.url].some(filled) || item.technologies.length || item.bullets.length
      ),
    experience: resume.experience
      .map((item) => ({ ...item, bullets: filledBullets(item.bullets) }))
      .filter((item) => [item.title, item.organization, item.location].some(filled) || item.bullets.length),
  };
  const { fullName, email, phone, location, links } = printed.contact;
  const empty =
    ![fullName, email, phone, location].some(filled) &&
    !links.length &&
    (["education", "coursework", "skills", "projects", "experience"] as const).every((key) => !printed[key].length);
  return empty ? null : printed;
}
