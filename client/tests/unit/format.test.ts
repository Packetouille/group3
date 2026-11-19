import { expect, it } from "vitest";
import type { ResumeEvidence } from "../../src/store/api/jobsApi";
import type { ResumeDocument } from "../../src/store/api/resumeApi";
import type { SuggestionChange } from "../../src/store/api/suggestionsApi";
import {
  canEdit,
  changePlace,
  changeText,
  changeTexts,
  evidencePath,
  evidencePaths,
  formatWhen,
  jobWhere,
  linkText,
  monthRange,
  printedResume,
} from "../../src/utils/format";

// Local times, so the results don't depend on the time zone.
const now = new Date(2026, 9, 8, 18, 0);
const at = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();

it.each([
  [at(2026, 9, 8, 14, 14), /^today at 2:14\sPM$/],
  [at(2026, 9, 1, 14, 30), /^Oct 1 at 2:30\sPM$/],
  [at(2025, 11, 31, 9, 5), /^Dec 31, 2025 at 9:05\sAM$/],
])("says when %s was", (iso, expected) => {
  expect(formatWhen(iso, now)).toMatch(expected);
});

it("says where a job is, leaving out what the board didn't say", () => {
  expect(jobWhere({ location: "Baltimore, MD", workplace: "hybrid" })).toBe("Baltimore, MD · Hybrid");
  expect(jobWhere({ location: null, workplace: "remote" })).toBe("Remote");
  expect(jobWhere({ location: "Towson, MD", workplace: "unknown" })).toBe("Towson, MD");
  expect(jobWhere({ location: null, workplace: "unknown" })).toBe("");
});

const resume: ResumeDocument = {
  contact: { fullName: "John Doe", email: "", phone: "", location: "Towson, MD", links: [] },
  education: [
    {
      id: "towson",
      school: "Towson University",
      degree: "B.S.",
      major: "Computer Science",
      startMonth: null,
      endMonth: "2027-05",
      inProgress: true,
    },
    { id: "ccbc", school: "CCBC", degree: "", major: "", startMonth: null, endMonth: null, inProgress: false },
  ],
  coursework: [{ id: "databases", name: "Database Systems" }],
  skills: [{ id: "git", name: "Git" }],
  projects: [
    {
      id: "tracker",
      name: "Campus Inventory Tracker",
      context: "Class project",
      startMonth: null,
      endMonth: null,
      ongoing: false,
      technologies: ["React", "SQL"],
      url: "",
      bullets: [{ id: "tracker-1", text: "Built an inventory web app for a class project." }],
    },
  ],
  experience: [
    {
      id: "help-desk",
      title: "IT Help Desk Assistant",
      organization: "Towson University",
      location: "Towson, MD",
      startMonth: null,
      endMonth: null,
      current: true,
      bullets: [],
    },
    {
      id: "untitled",
      title: "",
      organization: "",
      location: "",
      startMonth: null,
      endMonth: null,
      current: false,
      bullets: [{ id: "untitled-1", text: "Answered calls for the front desk." }],
    },
  ],
};

it.each<[ResumeEvidence, string]>([
  [
    { section: "projects", itemId: "tracker", field: "technologies", quote: "React" },
    "Projects → Campus Inventory Tracker → Technologies",
  ],
  [
    { section: "projects", itemId: "tracker", bulletId: "tracker-1", quote: "Built an inventory web app" },
    "Projects → Campus Inventory Tracker → “Built an inventory web app”",
  ],
  [{ section: "skills", itemId: "git", field: "name", quote: "Git" }, "Skills → Git"],
  [
    { section: "coursework", itemId: "databases", field: "name", quote: "Database Systems" },
    "Coursework → Database Systems",
  ],
  [
    { section: "education", itemId: "towson", field: "major", quote: "Computer Science" },
    "Education → B.S. Computer Science",
  ],
  [{ section: "education", itemId: "ccbc", field: "school", quote: "CCBC" }, "Education → CCBC"],
  [
    { section: "education", itemId: "towson", field: "endMonth", quote: "2027-05" },
    "Education → B.S. Computer Science → End date",
  ],
  [
    { section: "experience", itemId: "help-desk", field: "location", quote: "Towson, MD" },
    "Experience → IT Help Desk Assistant, Towson University → Location",
  ],
  [{ section: "contact", field: "location", quote: "Towson, MD" }, "Contact → Location"],
  [{ section: "projects", itemId: "deleted", field: "technologies", quote: "React" }, "Projects"],
  [
    { section: "experience", itemId: "untitled", bulletId: "untitled-1", quote: "Answered calls" },
    "Experience → “Answered calls”",
  ],
])("labels evidence %j", (evidence, expected) => {
  expect(evidencePath(evidence, resume)).toBe(expected);
});

it("lists each place once when two fields of one item read the same", () => {
  const towson = { section: "education", itemId: "towson" } as const;
  expect(
    evidencePaths(
      [
        { ...towson, field: "major", quote: "Computer Science" },
        { ...towson, field: "degree", quote: "B.S." },
        { ...towson, field: "endMonth", quote: "2027-05" },
      ],
      resume
    )
  ).toEqual(["Education → B.S. Computer Science", "Education → B.S. Computer Science → End date"]);
});

const rewrite: SuggestionChange = {
  operation: "replace_bullet",
  target: { section: "projects", itemId: "tracker", bulletId: "tracker-1" },
  beforeValue: "Built an inventory web app for a class project.",
  proposedValue: "Built a campus inventory tracker with React and SQL.",
};

it.each<[SuggestionChange, string, string[]]>([
  [rewrite, "Rewrite a bullet", ["Projects", "Campus Inventory Tracker", "Bullet 1"]],
  [
    {
      operation: "append_bullet",
      target: { section: "experience", itemId: "help-desk" },
      beforeValue: null,
      proposedValue: { id: "new", text: "Reset account passwords." },
    },
    "Add a bullet",
    ["Experience", "IT Help Desk Assistant, Towson University", "New bullet"],
  ],
  [
    {
      operation: "set_field",
      target: { section: "projects", itemId: "tracker", field: "context" },
      beforeValue: "Class project",
      proposedValue: "Database Systems class project",
    },
    "Update the context",
    ["Projects", "Campus Inventory Tracker", "Context"],
  ],
  [
    {
      operation: "set_field",
      target: { section: "education", itemId: "towson", field: "major" },
      beforeValue: "Computer Science",
      proposedValue: "Computer Science and Mathematics",
    },
    "Update the major",
    ["Education", "B.S. Computer Science", "Major"],
  ],
  [
    {
      operation: "set_field",
      target: { section: "contact", field: "location" },
      beforeValue: "Towson, MD",
      proposedValue: "Baltimore, MD",
    },
    "Update the location",
    ["Contact", "Location"],
  ],
  [
    { operation: "add_item", target: { section: "skills" }, beforeValue: null, proposedValue: { id: "r", name: "R" } },
    "Add a skill",
    ["Skills", "New skill"],
  ],
  [
    {
      operation: "add_item",
      target: { section: "coursework" },
      beforeValue: null,
      proposedValue: { id: "stats", name: "Statistics 101" },
    },
    "Add a course",
    ["Coursework", "New course"],
  ],
  // The item or bullet was removed after the suggestion was made.
  [
    { ...rewrite, target: { section: "projects", itemId: "deleted", bulletId: "tracker-1" } },
    "Rewrite a bullet",
    ["Projects"],
  ],
  [
    { ...rewrite, target: { section: "projects", itemId: "tracker", bulletId: "deleted" } },
    "Rewrite a bullet",
    ["Projects", "Campus Inventory Tracker"],
  ],
  // An untitled job keeps its place, without a name.
  [
    { ...rewrite, target: { section: "experience", itemId: "untitled", bulletId: "untitled-1" } },
    "Rewrite a bullet",
    ["Experience", "Bullet 1"],
  ],
])("says what %j changes, and where", (change, text, place) => {
  expect(changeText(change)).toBe(text);
  expect(changePlace(change, resume)).toEqual(place);
});

it.each<[SuggestionChange, { current: string | null; proposed: string }]>([
  [
    rewrite,
    {
      current: "Built an inventory web app for a class project.",
      proposed: "Built a campus inventory tracker with React and SQL.",
    },
  ],
  [
    {
      operation: "append_bullet",
      target: { section: "projects", itemId: "tracker" },
      beforeValue: null,
      proposedValue: { id: "new", text: "Designed the database schema." },
    },
    { current: null, proposed: "Designed the database schema." },
  ],
  [
    {
      operation: "set_field",
      target: { section: "projects", itemId: "tracker", field: "context" },
      beforeValue: "",
      proposedValue: "Class project",
    },
    { current: null, proposed: "Class project" },
  ],
  [
    { operation: "add_item", target: { section: "skills" }, beforeValue: null, proposedValue: { id: "r", name: "R" } },
    { current: null, proposed: "R" },
  ],
])("shows the current and suggested text of %j", (change, texts) => {
  expect(changeTexts(change)).toEqual(texts);
});

it("lets the person reword any change but a whole new project, job, or school", () => {
  expect(canEdit(rewrite)).toBe(true);
  const add = (section: "skills" | "coursework" | "projects"): SuggestionChange => ({
    operation: "add_item",
    target: { section },
    beforeValue: null,
    proposedValue: {},
  });
  expect(canEdit(add("skills"))).toBe(true);
  expect(canEdit(add("coursework"))).toBe(true);
  expect(canEdit(add("projects"))).toBe(false);
});

it.each<[string | null, string | null, "present" | "expected" | undefined, string]>([
  ["2026-08", "2026-09", undefined, "Aug – Sep 2026"],
  ["2025-06", "2026-01", undefined, "Jun 2025 – Jan 2026"],
  ["2026-08", "2026-08", undefined, "Aug 2026"],
  ["2025-08", null, "present", "Aug 2025 – Present"],
  // Ongoing wins over an end date left behind.
  ["2025-08", "2025-12", "present", "Aug 2025 – Present"],
  ["2023-08", "2027-05", "expected", "Expected May 2027"],
  ["2023-08", null, "expected", "Aug 2023 – Present"],
  ["2026-08", null, undefined, "Aug 2026"],
  [null, "2026-09", undefined, "Sep 2026"],
  [null, null, "present", "Present"],
  [null, null, undefined, ""],
  // Read from the text, so no time zone moves the first of a month back a month.
  ["2026-01", "2026-12", undefined, "Jan – Dec 2026"],
])("writes %j to %j (%s) as %j", (start, end, until, text) => {
  expect(monthRange(start, end, until)).toBe(text);
});

it.each([
  ["https://www.example.com/alex-rivera/", "example.com/alex-rivera"],
  ["http://github.com/alex", "github.com/alex"],
  [" https://linkedin.com/in/alex ", "linkedin.com/in/alex"],
])("shows the link %j as %j", (url, text) => {
  expect(linkText(url)).toBe(text);
});

const blankResume: ResumeDocument = {
  contact: { fullName: "", email: "", phone: "", location: "", links: [{ id: "l", label: "GitHub", url: " " }] },
  education: [{ id: "e", school: " ", degree: "", major: "", startMonth: "2023-08", endMonth: null, inProgress: true }],
  coursework: [{ id: "c", name: "" }],
  skills: [],
  projects: [
    {
      id: "p",
      name: "",
      context: "",
      startMonth: null,
      endMonth: null,
      ongoing: false,
      technologies: [" "],
      url: "",
      bullets: [{ id: "b", text: " " }],
    },
  ],
  experience: [],
};

it("leaves blanks out of a printed resume, and finds nothing in one with only blanks and dates", () => {
  expect(printedResume(blankResume)).toBeNull();

  const project = {
    ...blankResume.projects[0],
    bullets: [...blankResume.projects[0].bullets, { id: "c", text: "Built it." }],
  };
  const printed = printedResume({ ...blankResume, projects: [project] });
  expect(printed?.contact.links).toEqual([]);
  expect(printed?.education).toEqual([]);
  expect(printed?.coursework).toEqual([]);
  expect(printed?.projects).toEqual([{ ...project, technologies: [], bullets: [{ id: "c", text: "Built it." }] }]);
});
