import { randomUUID } from "node:crypto";
import { UniqueConstraintError } from "sequelize";
import { sequelize } from "../../src/database";
import { JobMatch, Resume, ResumeAnalysis, StudentProfile } from "../../src/database/models";
import { JobMatchModel } from "../../src/database/models/jobMatch";
import { ResumeAnalysisModel } from "../../src/database/models/resumeAnalysis";
import { emptyResumeDocument } from "../../src/schemas/resume";
import { createStudent, findJohnId } from "./fixtures";

let johnId: string;
let resumeId: string;
const itemId = randomUUID();

const jobFor = (fields: Partial<JobMatchModel> = {}) => ({
  resumeId,
  batchId: randomUUID(),
  position: 1,
  source: "demo" as const,
  title: "Software Engineering Intern",
  company: "Acme Health",
  location: "Baltimore, MD",
  workplace: "hybrid" as const,
  roleLevel: "internship" as const,
  sourceUrl: "https://example.com/jobs/1",
  descriptionText: "Experience with React. Familiarity with automated testing.",
  searchedAt: new Date(),
  ...fields,
});

const analysisFor = (jobMatchId: string, fields: Partial<ResumeAnalysisModel> = {}) => ({
  jobMatchId,
  resumeVersion: 1,
  resumeSavedAt: new Date(),
  resumeSnapshot: emptyResumeDocument(),
  result: {
    fitLabel: "good" as const,
    summary: "Your project work shows the core skills.",
    requirements: [
      {
        requirement: "React",
        postingExcerpt: "Experience with React",
        assessment: "demonstrated" as const,
        explanation: "Listed in the Campus Inventory Tracker's technologies.",
        resumeEvidence: [{ section: "projects" as const, itemId, field: "technologies", quote: "React" }],
      },
      {
        requirement: "Automated testing",
        postingExcerpt: "Familiarity with automated testing",
        assessment: "missing" as const,
        explanation: "No automated testing experience appears in the saved resume.",
        resumeEvidence: [],
      },
    ],
  },
  model: "test-model",
  promptVersion: "v1",
  ...fields,
});

beforeAll(async () => {
  johnId = await findJohnId();
});

beforeEach(async () => {
  await StudentProfile.destroy({ where: { id: johnId } });
  resumeId = (await createStudent(johnId)).id;
});

afterAll(async () => {
  await StudentProfile.destroy({ where: { id: johnId } });
  await sequelize.close();
});

it("stores a search batch and a comparison for one of its jobs", async () => {
  const batchId = randomUUID();
  const jobs = await JobMatch.bulkCreate([
    jobFor({ batchId, position: 1 }),
    jobFor({ batchId, position: 2, title: "Data Analyst Intern", company: "Northwind" }),
    jobFor({ batchId, position: 3, title: "Junior Web Developer", company: "Brightline", workplace: "remote" }),
  ]);
  await ResumeAnalysis.create(analysisFor(jobs[0]!.id));

  const saved = await JobMatch.findAll({ where: { batchId }, include: ResumeAnalysis, order: [["position", "ASC"]] });
  expect(saved.map((job) => job.company)).toEqual(["Acme Health", "Northwind", "Brightline"]);
  expect(saved[0]?.get("ResumeAnalyses")).toEqual([expect.objectContaining({ result: analysisFor("").result })]);
  expect(saved[1]?.get("ResumeAnalyses")).toEqual([]);
});

it("rejects a duplicate position in the same batch only", async () => {
  const batchId = randomUUID();
  await JobMatch.create(jobFor({ batchId }));
  await expect(JobMatch.create(jobFor({ batchId }))).rejects.toBeInstanceOf(UniqueConstraintError);
  await expect(JobMatch.create(jobFor())).resolves.toBeDefined();
});

it("rejects an unknown source, workplace, or role level, a non-positive position, and non-http links", async () => {
  await expect(JobMatch.create(jobFor({ position: 0 }))).rejects.toThrow(/job_matches_position_check/);
  await expect(JobMatch.create(jobFor({ source: "linkedin" as never }))).rejects.toThrow(/job_matches_source_check/);
  await expect(JobMatch.create(jobFor({ workplace: "moon" as never }))).rejects.toThrow(/job_matches_workplace_check/);
  await expect(JobMatch.create(jobFor({ roleLevel: "senior" as never }))).rejects.toThrow(
    /job_matches_role_level_check/
  );
  await expect(JobMatch.create(jobFor({ sourceUrl: "javascript:alert(1)" }))).rejects.toThrow(
    /job_matches_source_url_check/
  );
  await expect(JobMatch.create(jobFor({ sourceUrl: "HTTPS://example.com/jobs/2" }))).resolves.toBeDefined();
});

it("rejects a malformed analysis result or resume snapshot", async () => {
  const job = await JobMatch.create(jobFor());
  const badResult = { fitLabel: "great", summary: "", requirements: [] } as never;
  await expect(ResumeAnalysis.create(analysisFor(job.id, { result: badResult }))).rejects.toMatchObject({
    errors: [expect.objectContaining({ path: "result" })],
  });
  const badSnapshot = { ...emptyResumeDocument(), skills: [{ name: "SQL" }] } as never;
  await expect(ResumeAnalysis.create(analysisFor(job.id, { resumeSnapshot: badSnapshot }))).rejects.toMatchObject({
    errors: [expect.objectContaining({ path: "resumeSnapshot" })],
  });
});

it("deletes job matches and analyses with the resume", async () => {
  const job = await JobMatch.create(jobFor());
  await ResumeAnalysis.create(analysisFor(job.id));
  await Resume.destroy({ where: { id: resumeId } });
  expect(await JobMatch.count({ where: { resumeId } })).toBe(0);
  expect(await ResumeAnalysis.count({ where: { jobMatchId: job.id } })).toBe(0);
});
