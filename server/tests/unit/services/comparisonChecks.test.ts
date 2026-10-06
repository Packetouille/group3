import { randomUUID } from "node:crypto";
import { analysisResultSchema } from "../../../src/schemas/analysis";
import { emptyResumeDocument, type ResumeDocument } from "../../../src/schemas/resume";
import {
  checkComparison,
  type ComparisonAnswer,
  comparisonAnswerSchema,
  comparisonInput,
} from "../../../src/services/ai/comparison";
import { strictJsonSchema } from "../../../src/services/ai/openai";

const ids = { project: randomUUID(), bullet: randomUUID(), react: randomUUID(), education: randomUUID() };

const resume: ResumeDocument = {
  ...emptyResumeDocument(),
  contact: {
    fullName: "John Doe",
    email: "john@example.com",
    phone: "410-555-0199",
    location: "Baltimore, MD",
    links: [],
  },
  education: [
    {
      id: ids.education,
      school: "Towson University",
      degree: "B.S.",
      major: "Computer Science",
      startMonth: "2023-08",
      endMonth: "2027-05",
      inProgress: true,
    },
  ],
  skills: [{ id: ids.react, name: "React" }],
  projects: [
    {
      id: ids.project,
      name: "Campus Inventory Tracker",
      context: "Class project",
      startMonth: null,
      endMonth: null,
      ongoing: false,
      technologies: ["React", "SQL"],
      url: "",
      bullets: [{ id: ids.bullet, text: "Built an inventory web app for a class project." }],
    },
  ],
};

const posting =
  "Acme Health is hiring a Software Engineering Intern in Baltimore, MD. Requirements: Experience with React. " +
  "Knowledge of SQL. Familiarity with Git. Experience with automated testing. " +
  "Must be authorized to work in the United States.";

type Requirement = ComparisonAnswer["requirements"][number];
type Evidence = Requirement["resumeEvidence"][number];
const evidence = (overrides: Partial<Evidence>): Evidence => ({
  section: "projects",
  itemId: ids.project,
  bulletId: null,
  field: "technologies",
  quote: "React",
  ...overrides,
});
const requirement = (overrides: Partial<Requirement>): Requirement => ({
  requirement: "React",
  postingExcerpt: "Experience with React",
  assessment: "demonstrated",
  explanation: "You list React in the Campus Inventory Tracker.",
  resumeEvidence: [evidence({})],
  ...overrides,
});
const missing = (name: string, postingExcerpt: string): Requirement =>
  requirement({
    requirement: name,
    postingExcerpt,
    assessment: "missing",
    explanation: "Not shown.",
    resumeEvidence: [],
  });
const answer = (requirements: Requirement[], fitLabel: ComparisonAnswer["fitLabel"] = "good"): ComparisonAnswer => ({
  fitLabel,
  summary: "You show most of the core skills.",
  requirements,
});
const check = (requirements: Requirement[], fitLabel?: ComparisonAnswer["fitLabel"]) =>
  checkComparison(answer(requirements, fitLabel), resume, posting);
const evidenceOf = (one: Evidence) => check([requirement({ resumeEvidence: [one] })])!.requirements[0]!.resumeEvidence;
const contact = (field: string, quote: string) => evidence({ section: "contact", itemId: null, field, quote });

describe("the request", () => {
  it("uses an answer format OpenAI's strict mode accepts", () => {
    expect(() => strictJsonSchema(comparisonAnswerSchema)).not.toThrow();
  });

  it("sends the posting and only the contact location", () => {
    const job = { title: "Intern", company: "Acme", location: null, workplace: "hybrid", descriptionText: posting };
    const sent = JSON.parse(comparisonInput(resume, job));
    expect(sent.resume.contact).toEqual({ location: "Baltimore, MD" });
    expect(sent.job.text).toBe(posting);
  });
});

describe("checkComparison", () => {
  it("keeps requirements quoted from the posting, with evidence that quotes the resume", () => {
    const result = check([
      requirement({
        resumeEvidence: [
          evidence({}),
          evidence({ section: "skills", itemId: ids.react, field: "name" }),
          evidence({ bulletId: ids.bullet, field: null, quote: "inventory web app" }),
        ],
      }),
      missing("Automated testing", "Experience with automated testing."),
    ])!;
    expect(analysisResultSchema.safeParse(result).success).toBe(true);
    expect(result).toMatchObject({ fitLabel: "good", summary: "You show most of the core skills." });
    expect(result.requirements.map((kept) => kept.assessment)).toEqual(["demonstrated", "missing"]);
    expect(result.requirements[0]!.resumeEvidence).toEqual([
      { section: "projects", itemId: ids.project, field: "technologies", quote: "React" },
      { section: "skills", itemId: ids.react, field: "name", quote: "React" },
      { section: "projects", itemId: ids.project, bulletId: ids.bullet, quote: "inventory web app" },
    ]);
  });

  it("accepts the contact location as evidence, but no other contact detail", () => {
    expect(evidenceOf(contact("location", "Baltimore, MD"))).toEqual([
      { section: "contact", field: "location", quote: "Baltimore, MD" },
    ]);
    expect(evidenceOf(contact("fullName", "John Doe"))).toEqual([]);
    expect(evidenceOf(contact("phone", "410-555-0199"))).toEqual([]);
    expect(evidenceOf(contact("email", "john@example.com"))).toEqual([]);
  });

  it("drops evidence that doesn't quote the resume, and downgrades a requirement left without any", () => {
    const bad = [
      evidence({ itemId: randomUUID() }),
      evidence({ section: "skills" }),
      evidence({ bulletId: randomUUID(), field: null }),
      evidence({ bulletId: ids.bullet, field: null, quote: "mobile app" }),
      evidence({ bulletId: ids.bullet, field: null, quote: "an" }), // too short to count as a quote
      evidence({ section: "education", itemId: ids.education, field: "major", quote: "Science" }), // part of a value
      evidence({ quote: "React, SQL" }), // spans two entries
      evidence({ quote: "eact" }),
      evidence({ section: "education", itemId: ids.education, field: "inProgress", quote: "true" }),
      evidence({ field: "bullets", quote: "inventory" }),
      evidence({ field: "id", quote: ids.project }),
      evidence({ field: "x".repeat(51) }),
      evidence({ field: null }),
    ];
    for (const one of bad) {
      const result = check([requirement({ resumeEvidence: [one] })])!;
      expect(result.requirements[0]).toMatchObject({ assessment: "unverified", resumeEvidence: [] });
    }
  });

  it("keeps evidence only on demonstrated requirements", () => {
    const result = check([
      requirement({ requirement: "React", assessment: "missing" }),
      requirement({ requirement: "SQL", postingExcerpt: "Knowledge of SQL", assessment: "unverified" }),
    ])!;
    expect(result.requirements.map((kept) => kept.resumeEvidence)).toEqual([[], []]);
  });

  it("replaces a downgraded requirement's explanation, so the AI's claim isn't shown", () => {
    const claim = requirement({
      requirement: "SQL",
      postingExcerpt: "Knowledge of SQL",
      explanation: "You used PostgreSQL at Amazon for 3 years.",
      resumeEvidence: [evidence({ quote: "PostgreSQL" })],
    });
    expect(check([claim])!.requirements[0]!.explanation).toBe("Your resume doesn't clearly show this.");
  });

  it("drops requirements whose excerpt isn't at least three words from the posting", () => {
    const result = check([
      requirement({}),
      requirement({ requirement: "Kubernetes", postingExcerpt: "Experience with Kubernetes" }),
      requirement({ requirement: "Docker", postingExcerpt: "xperience with Rea" }),
      requirement({ requirement: "Security clearance", postingExcerpt: "the" }),
      requirement({ requirement: "Five years of Go", postingExcerpt: "Experience" }),
    ])!;
    expect(result.requirements.map((kept) => kept.requirement)).toEqual(["React"]);
  });

  it("drops requirements with an empty or overlong name or explanation", () => {
    const result = check([
      requirement({ requirement: "" }),
      requirement({ requirement: "x".repeat(201) }),
      requirement({ explanation: "" }),
      requirement({ explanation: "x".repeat(1001) }),
      missing("Git", "Familiarity with Git."),
    ])!;
    expect(result.requirements.map((kept) => kept.requirement)).toEqual(["Git"]);
  });

  it("drops a repeated requirement or piece of evidence", () => {
    const result = check([
      requirement({ resumeEvidence: [evidence({}), evidence({})] }),
      requirement({ requirement: "react" }),
    ])!;
    expect(result.requirements).toHaveLength(1);
    expect(result.requirements[0]!.resumeEvidence).toHaveLength(1);
  });

  it("compares excerpts and quotes ignoring case and spacing", () => {
    const loose = requirement({ postingExcerpt: "experience   WITH react" });
    loose.resumeEvidence = [evidence({ quote: "react" })];
    expect(check([loose])!.requirements[0]!.assessment).toBe("demonstrated");
  });

  it("returns null when no requirement is left", () => {
    expect(check([requirement({ postingExcerpt: "Experience with Kubernetes" })])).toBeNull();
    expect(check([])).toBeNull();
  });

  describe("the fit label", () => {
    const shown = (name: string, postingExcerpt: string) => requirement({ requirement: name, postingExcerpt });
    const unshown = (name: string, postingExcerpt: string) =>
      requirement({ requirement: name, postingExcerpt, resumeEvidence: [evidence({ quote: "Angular" })] });
    const authorization = requirement({
      requirement: "Work authorization",
      postingExcerpt: "authorized to work",
      assessment: "unverified",
      resumeEvidence: [],
    });

    it("becomes insufficient_evidence when nothing is demonstrated after the checks", () => {
      expect(check([unshown("React", "Experience with React")], "strong")!.fitLabel).toBe("insufficient_evidence");
    });

    it("is lowered to what the share still demonstrated supports, and its summary cleared", () => {
      const oneOfFour = check(
        [
          shown("React", "Experience with React"),
          unshown("SQL", "Knowledge of SQL"),
          unshown("Git", "Familiarity with Git."),
          missing("Automated testing", "Experience with automated testing."),
        ],
        "strong"
      )!;
      expect(oneOfFour).toMatchObject({ fitLabel: "partial", summary: "" });
    });

    it("stays good for the design's example of four of six demonstrated, and is never raised", () => {
      const fourOfSix = check(
        [
          shown("React", "Experience with React"),
          shown("SQL", "Knowledge of SQL"),
          shown("Git", "Familiarity with Git."),
          shown("Degree", "Software Engineering Intern"),
          missing("Automated testing", "Experience with automated testing."),
          authorization,
        ],
        "good"
      )!;
      expect(fourOfSix.fitLabel).toBe("good");
      expect(check([shown("React", "Experience with React")], "partial")!.fitLabel).toBe("partial");
    });
  });

  it("clears an overlong summary", () => {
    const long = { ...answer([requirement({})]), summary: "x".repeat(1001) };
    expect(checkComparison(long, resume, posting)!.summary).toBe("");
  });

  it("keeps up to ten requirements and three pieces of evidence, counting only those that pass", () => {
    const many = Array.from({ length: 12 }, (_, index) => requirement({ requirement: `React ${index}` }));
    expect(check(many)!.requirements).toHaveLength(10);

    const failing = ["Angular", "Vue", "Svelte"].map((quote) => evidence({ quote }));
    const passing = [
      evidence({}),
      evidence({ section: "skills", itemId: ids.react, field: "name" }),
      evidence({ quote: "SQL" }),
      evidence({ bulletId: ids.bullet, field: null, quote: "inventory web app" }),
    ];
    const kept = check([requirement({ resumeEvidence: [...failing, ...passing] })])!;
    expect(kept.requirements[0]).toMatchObject({ assessment: "demonstrated" });
    expect(kept.requirements[0]!.resumeEvidence).toHaveLength(3);

    const notInPosting = Array.from({ length: 10 }, (_, index) =>
      requirement({ requirement: `Go ${index}`, postingExcerpt: "Experience with Go" })
    );
    expect(check([...notInPosting, requirement({})])!.requirements.map((one) => one.requirement)).toEqual(["React"]);
  });
});
