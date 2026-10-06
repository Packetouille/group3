import { randomUUID } from "node:crypto";
import { emptyResumeDocument, lastJobSearchSchema, ResumeDocument, resumeDocumentSchema } from "../../../src/schemas/resume";

const sample = (): ResumeDocument => ({
  contact: {
    fullName: "John Doe",
    email: "john.doe@example.com",
    phone: "",
    location: "Baltimore, MD",
    links: [{ id: randomUUID(), label: "GitHub", url: "https://github.com/johndoe" }],
  },
  education: [
    {
      id: randomUUID(),
      school: "Towson University",
      degree: "B.S.",
      major: "Computer Science",
      startMonth: "2023-08",
      endMonth: "2027-05",
      inProgress: true,
    },
  ],
  coursework: [{ id: randomUUID(), name: "Database Systems" }],
  skills: [{ id: randomUUID(), name: "SQL" }],
  projects: [
    {
      id: randomUUID(),
      name: "Campus Inventory Tracker",
      context: "Database Systems · Class project",
      startMonth: "2026-08",
      endMonth: null,
      ongoing: true,
      technologies: ["React", "SQL"],
      url: "",
      bullets: [{ id: randomUUID(), text: "Built an inventory web app for a class project." }],
    },
  ],
  experience: [],
});

describe("resumeDocumentSchema", () => {
  it("accepts an empty and a filled-in resume", () => {
    expect(resumeDocumentSchema.safeParse(emptyResumeDocument()).success).toBe(true);
    expect(resumeDocumentSchema.safeParse(sample()).success).toBe(true);
  });

  it("rejects months that aren't YYYY-MM", () => {
    const doc = sample();
    doc.education[0]!.startMonth = "Aug 2023";
    expect(resumeDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it("rejects non-http links", () => {
    const doc = sample();
    doc.contact.links[0]!.url = "javascript:alert(1)";
    expect(resumeDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it("rejects duplicate item IDs", () => {
    const doc = sample();
    doc.skills[0]!.id = doc.coursework[0]!.id;
    expect(resumeDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it("rejects unknown fields and missing sections", () => {
    expect(resumeDocumentSchema.safeParse({ ...sample(), extra: true }).success).toBe(false);
    const { skills: _skills, ...missing } = sample();
    expect(resumeDocumentSchema.safeParse(missing).success).toBe(false);
  });
});

describe("lastJobSearchSchema", () => {
  it("accepts a search with zero results and rejects a negative count", () => {
    const search = {
      batchId: randomUUID(),
      searchedAt: new Date().toISOString(),
      resumeVersion: 1,
      filters: { roleLevel: "internship", location: "US", openToRemote: true },
      resultCount: 0,
    };
    expect(lastJobSearchSchema.safeParse(search).success).toBe(true);
    expect(lastJobSearchSchema.safeParse({ ...search, resultCount: -1 }).success).toBe(false);
    expect(lastJobSearchSchema.safeParse({ ...search, filters: {} }).success).toBe(false);
  });
});
