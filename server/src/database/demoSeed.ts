import { randomUUID } from "node:crypto";
import { CreationAttributes, QueryTypes, Transaction } from "sequelize";
import { sequelize } from ".";
import { AnalysisResult } from "../schemas/analysis";
import { emptyResumeDocument, ResumeDocument } from "../schemas/resume";
import { JobMatch, Note, Resume, ResumeAnalysis, StudentProfile, Suggestion } from "./models";
import { JobMatchModel } from "./models/jobMatch";

// Fictional demo data matching docs/approved_designs. Times are in EDT.
const at = (date: string, time: string) => new Date(`${date}T${time}-04:00`);
const id = () => randomUUID();
const demoModel = { model: "demo", promptVersion: "demo-v1" };

type Requirement = AnalysisResult["requirements"][number];
const requirement = (
  text: string,
  postingExcerpt: string,
  assessment: Requirement["assessment"],
  explanation: string,
  resumeEvidence: Requirement["resumeEvidence"] = []
): Requirement => ({ requirement: text, postingExcerpt, assessment, explanation, resumeEvidence });

const findUserId = async (email: string, transaction: Transaction) => {
  const [user] = await sequelize.query<{ id: string }>("SELECT id FROM auth.users WHERE email = :email", {
    replacements: { email },
    type: QueryTypes.SELECT,
    transaction,
  });
  if (!user) throw new Error(`Create ${email} in the Supabase Authentication dashboard first.`);
  return user.id;
};

const seedJohn = async (transaction: Transaction) => {
  const studentId = await findUserId("john.doe@example.com", transaction);
  const ids = { education: id(), tracker: id(), trackerBullet: id(), sql: id(), git: id() };
  const joinedAt = at("2026-09-15", "10:00:00");
  const trackerBullet = "Built an inventory web app for a class project.";
  const savedAt = at("2026-10-01", "14:14:00");
  const searchedAt = at("2026-10-01", "14:30:00");
  const batchId = id();

  const document: ResumeDocument = {
    contact: { fullName: "John Doe", email: "john.doe@example.com", phone: "", location: "Baltimore, MD", links: [] },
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
    coursework: ["Data Structures & Algorithms", "Database Systems", "Web Development"].map((name) => ({
      id: id(),
      name,
    })),
    skills: [
      { id: id(), name: "Java" },
      { id: id(), name: "Python" },
      { id: ids.sql, name: "SQL" },
      { id: id(), name: "React" },
      { id: ids.git, name: "Git" },
    ],
    projects: [
      {
        id: ids.tracker,
        name: "Campus Inventory Tracker",
        context: "Database Systems · Class project",
        startMonth: "2026-08",
        endMonth: "2026-09",
        ongoing: false,
        technologies: ["React", "SQL"],
        url: "",
        bullets: [{ id: ids.trackerBullet, text: trackerBullet }],
      },
    ],
    experience: [
      {
        id: id(),
        title: "IT Help Desk Assistant",
        organization: "Towson University",
        location: "Towson, MD",
        startMonth: "2025-08",
        endMonth: null,
        current: true,
        bullets: [{ id: id(), text: "Help students troubleshoot computer and account issues." }],
      },
    ],
  };

  await StudentProfile.create(
    {
      id: studentId,
      displayName: "John Doe",
      targetRole: "Software engineering",
      targetLevel: "internship",
      openToRemote: true,
      onboardingCompletedAt: joinedAt,
      createdAt: joinedAt,
    },
    { transaction }
  );
  // Version 2: the accepted SQL suggestion below was applied at 2:14 PM.
  const resume = await Resume.create(
    {
      studentId,
      document,
      version: 2,
      savedAt,
      lastJobSearch: {
        batchId,
        searchedAt: searchedAt.toISOString(),
        resumeVersion: 2,
        filters: { roleLevel: "internship", location: "US", openToRemote: true },
        resultCount: 3,
      },
      createdAt: joinedAt,
    },
    { transaction }
  );

  // An older course note: its question was answered and its suggestions were reviewed.
  const courseNote = await Note.create(
    {
      resumeId: resume.id,
      category: "course",
      body:
        "I finished Database Systems this semester. " +
        "I learned SQL and designed normalized schemas for a campus app.",
      followUpQuestion: "Which project did you use SQL in, and what did you build?",
      generatedAt: at("2026-09-20", "14:01:00"),
      createdAt: at("2026-09-20", "14:00:00"),
      ...demoModel,
    },
    { transaction }
  );
  await Note.create(
    {
      resumeId: resume.id,
      parentNoteId: courseNote.id,
      category: "project",
      body: "I used SQL in the Campus Inventory Tracker for the item tables and search.",
      generatedAt: at("2026-09-21", "09:31:00"),
      createdAt: at("2026-09-21", "09:30:00"),
      ...demoModel,
    },
    { transaction }
  );
  const sqlSkill = { id: ids.sql, name: "SQL" };
  await Suggestion.bulkCreate(
    [
      {
        noteId: courseNote.id,
        title: "Add a skill you used",
        operation: "add_item",
        target: { section: "skills" },
        beforeValue: null,
        proposedValue: sqlSkill,
        rationale: "SQL is a skill employers search for, and your note shows you used it.",
        evidence: [{ noteId: courseNote.id, excerpt: "I learned SQL" }],
        status: "accepted",
        approvedValue: sqlSkill,
        baseResumeVersion: 1,
        appliedResumeVersion: 2,
        reviewedAt: savedAt,
        createdAt: courseNote.generatedAt!,
      },
      {
        noteId: courseNote.id,
        title: "Add a project detail",
        operation: "append_bullet",
        target: { section: "projects", itemId: ids.tracker },
        beforeValue: null,
        proposedValue: { id: id(), text: "Designed normalized database schemas for a campus app." },
        rationale: "Shows database design work beyond writing queries.",
        evidence: [{ noteId: courseNote.id, excerpt: "designed normalized schemas for a campus app" }],
        status: "dismissed",
        baseResumeVersion: 1,
        reviewedAt: at("2026-10-01", "14:15:00"),
        createdAt: courseNote.generatedAt!,
      },
    ],
    { transaction }
  );

  // The update from the designs: one pending suggestion and one open question ("Review 2").
  const projectNote = await Note.create(
    {
      resumeId: resume.id,
      category: "project",
      body:
        "I finished our Campus Inventory Tracker using React and SQL. " +
        "I designed the database schema and built the item search and filtering.",
      followUpQuestion: "Did you build this alone or with a team, and which parts were yours?",
      generatedAt: at("2026-10-01", "14:28:30"),
      createdAt: at("2026-10-01", "14:28:00"),
      ...demoModel,
    },
    { transaction }
  );
  await Suggestion.create(
    {
      noteId: projectNote.id,
      title: "Clarify your contribution",
      operation: "replace_bullet",
      target: { section: "projects", itemId: ids.tracker, bulletId: ids.trackerBullet },
      beforeValue: trackerBullet,
      proposedValue:
        "Built a campus inventory tracker using React and SQL; " +
        "designed the database schema and implemented item search and filtering.",
      rationale:
        "Names the tools you used and makes your individual contribution clear, " +
        "so an employer can see your relevant experience.",
      evidence: [
        { noteId: projectNote.id, excerpt: "I designed the database schema and built the item search and filtering." },
      ],
      baseResumeVersion: 2,
      createdAt: projectNote.generatedAt!,
    },
    { transaction }
  );

  // Evidence and explanations shared by the comparisons below.
  const tech = (quote: string) => ({ section: "projects" as const, itemId: ids.tracker, field: "technologies", quote });
  const skill = (itemId: string, quote: string) => ({ section: "skills" as const, itemId, field: "name", quote });
  const degree = { section: "education" as const, itemId: ids.education, field: "major", quote: "Computer Science" };
  const inTracker = "Listed in the Campus Inventory Tracker's technologies.";
  const inSkills = "Listed in your technical skills.";
  const inDegree = "B.S. Computer Science, expected May 2027.";
  const notShown = "The resume does not establish whether this requirement is met.";

  type DemoJob = Omit<CreationAttributes<JobMatchModel>, "resumeId" | "batchId" | "source" | "searchedAt">;
  const jobs: { job: DemoJob; result: AnalysisResult }[] = [
    {
      job: {
        position: 1,
        title: "Software Engineering Intern",
        company: "Acme Health",
        location: "Baltimore, MD",
        workplace: "hybrid",
        roleLevel: "internship",
        sourceUrl: "https://example.com/jobs/acme-health-software-engineering-intern",
        descriptionText:
          "Acme Health is hiring a Software Engineering Intern for summer 2027 to build internal tools. " +
          "Requirements: Experience with React. Knowledge of SQL. Familiarity with Git. " +
          "Pursuing a degree in Computer Science or a related field. Experience with automated testing. " +
          "Must be authorized to work in the United States.",
      },
      result: {
        fitLabel: "good",
        summary: "Your project work shows most of the core skills; testing experience is the main gap.",
        requirements: [
          requirement("React", "Experience with React", "demonstrated", inTracker, [tech("React")]),
          requirement("SQL", "Knowledge of SQL", "demonstrated", inTracker, [tech("SQL")]),
          requirement("Git", "Familiarity with Git", "demonstrated", inSkills, [skill(ids.git, "Git")]),
          requirement(
            "CS degree in progress",
            "Pursuing a degree in Computer Science or a related field",
            "demonstrated",
            inDegree,
            [degree]
          ),
          requirement(
            "Automated testing",
            "Experience with automated testing",
            "missing",
            "No automated testing experience appears in the saved resume."
          ),
          requirement("Work authorization", "Must be authorized to work in the United States", "unverified", notShown),
        ],
      },
    },
    {
      job: {
        position: 2,
        title: "Data Analyst Intern",
        company: "Northwind",
        location: "Washington, DC",
        workplace: "hybrid",
        roleLevel: "internship",
        sourceUrl: "https://example.com/jobs/northwind-data-analyst-intern",
        descriptionText:
          "Northwind's analytics team is hiring a Data Analyst Intern. " +
          "Requirements: Strong SQL skills. Experience with Python for data analysis. " +
          "Experience with Tableau or Power BI. Pursuing a degree in a quantitative field.",
      },
      result: {
        fitLabel: "partial",
        summary: "Your SQL and degree fit, but the resume shows no data analysis or dashboard work yet.",
        requirements: [
          requirement("SQL", "Strong SQL skills", "demonstrated", inSkills, [skill(ids.sql, "SQL")]),
          requirement(
            "Python for data analysis",
            "Experience with Python for data analysis",
            "unverified",
            "Python is listed, but no data analysis work is shown."
          ),
          requirement(
            "Tableau or Power BI",
            "Experience with Tableau or Power BI",
            "missing",
            "No dashboard tools appear in the saved resume."
          ),
          requirement("Quantitative degree", "Pursuing a degree in a quantitative field", "demonstrated", inDegree, [
            degree,
          ]),
        ],
      },
    },
    {
      job: {
        position: 3,
        title: "Junior Web Developer",
        company: "Brightline",
        location: "United States",
        workplace: "remote",
        roleLevel: "entry_level",
        sourceUrl: "https://example.com/jobs/brightline-junior-web-developer",
        descriptionText:
          "Brightline is hiring a remote Junior Web Developer. " +
          "Requirements: Experience with React. Familiarity with Git. " +
          "Experience building web applications. Strong communication skills.",
      },
      result: {
        fitLabel: "good",
        summary: "Your React project and tools match the role.",
        requirements: [
          requirement("React", "Experience with React", "demonstrated", inTracker, [tech("React")]),
          requirement("Git", "Familiarity with Git", "demonstrated", inSkills, [skill(ids.git, "Git")]),
          requirement(
            "Building web applications",
            "Experience building web applications",
            "demonstrated",
            "Your Campus Inventory Tracker is a web app.",
            [{ section: "projects", itemId: ids.tracker, bulletId: ids.trackerBullet, quote: trackerBullet }]
          ),
          requirement("Communication", "Strong communication skills", "unverified", notShown),
        ],
      },
    },
  ];

  const matches = await JobMatch.bulkCreate(
    jobs.map(({ job }) => ({
      ...job,
      resumeId: resume.id,
      batchId,
      source: "demo" as const,
      searchedAt,
      createdAt: searchedAt,
    })),
    { transaction }
  );
  await ResumeAnalysis.bulkCreate(
    matches.map((match, index) => ({
      jobMatchId: match.id,
      resumeVersion: resume.version,
      resumeSavedAt: savedAt,
      resumeSnapshot: document,
      result: jobs[index]!.result,
      createdAt: at("2026-10-01", "14:31:00"),
      ...demoModel,
    })),
    { transaction }
  );
};

const seedJane = async (transaction: Transaction) => {
  const studentId = await findUserId("jane.doe@example.com", transaction);
  await StudentProfile.create(
    { id: studentId, displayName: "Jane Doe", targetRole: "Data analysis", targetLevel: "internship" },
    { transaction }
  );
  await Resume.create(
    {
      studentId,
      document: {
        ...emptyResumeDocument(),
        contact: { fullName: "Jane Doe", email: "jane.doe@example.com", phone: "", location: "Towson, MD", links: [] },
        education: [
          {
            id: id(),
            school: "Towson University",
            degree: "B.S.",
            major: "Information Systems",
            startMonth: "2024-08",
            endMonth: "2028-05",
            inProgress: true,
          },
        ],
        skills: ["Excel", "SQL"].map((name) => ({ id: id(), name })),
      },
    },
    { transaction }
  );
};

// One transaction: if anything fails, or the demo already exists, nothing changes.
export const seedDemo = () =>
  sequelize.transaction(async (transaction) => {
    await seedJohn(transaction);
    await seedJane(transaction);
  });
