import { expect, it } from "vitest";
import type { ResumeEvidence } from "../../src/store/api/jobsApi";
import type { ResumeDocument } from "../../src/store/api/resumeApi";
import { evidencePath, evidencePaths, formatWhen, jobWhere } from "../../src/utils/format";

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
