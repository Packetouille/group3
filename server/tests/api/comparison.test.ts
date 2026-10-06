import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";

// Saved sample answers stand in for OpenAI; tests never make real calls.
jest.mock("../../src/services/ai/openai", () => ({
  ...jest.requireActual("../../src/services/ai/openai"),
  askOpenAI: jest.fn(),
}));

import { sequelize } from "../../src/database";
import { JobMatch, Resume, ResumeAnalysis } from "../../src/database/models";
import type { ComparisonAnswer } from "../../src/services/ai/comparison";
import { askOpenAI } from "../../src/services/ai/openai";
import { type Api, startApi } from "./harness";

const ai = jest.mocked(askOpenAI);
let api: Api;
let resumeId: string;
let jobId: string;
let trackerId: string;
let gitId: string;

beforeAll(async () => {
  api = await startApi();
  const resume = (await Resume.findOne({ where: { studentId: api.johnId } }))!;
  resumeId = resume.id;
  trackerId = resume.document.projects[0]!.id;
  gitId = resume.document.skills.find((skill) => skill.name === "Git")!.id;
  // Acme Health, the job the seed compared against resume version 2.
  jobId = (await JobMatch.findOne({ where: { resumeId, position: 1 } }))!.id;
});

beforeEach(() => ai.mockReset());

afterAll(() => api?.stop());

interface DetailJson {
  comparison: {
    resumeVersion: number;
    outOfDate: boolean;
    result: {
      fitLabel: string;
      requirements: { requirement: string; assessment: string; resumeEvidence: unknown[] }[];
    };
  };
}

const compare = (id = jobId, as = api.johnId) => api.request(`/api/jobs/${id}/comparison`, { method: "POST", as });
const dataOf = async (res: Response) => ((await res.json()) as { data: DetailJson }).data;
const answerWith = (answer: ComparisonAnswer) => ai.mockResolvedValue({ answer, model: "gpt-test" } as never);
const technologies = (quote: string) =>
  ({ section: "projects", itemId: trackerId, bulletId: null, field: "technologies", quote }) as const;
// Saving the resume makes the seeded comparisons out of date.
const changeResume = () => Resume.increment("version", { where: { id: resumeId } });

const sample = (): ComparisonAnswer => ({
  fitLabel: "good",
  summary: "You show most of the core skills; automated testing is the main gap.",
  requirements: [
    {
      requirement: "React",
      postingExcerpt: "Experience with React",
      assessment: "demonstrated",
      explanation: "You list React in the Campus Inventory Tracker.",
      resumeEvidence: [technologies("React")],
    },
    {
      requirement: "SQL",
      postingExcerpt: "Knowledge of SQL",
      assessment: "demonstrated",
      explanation: "You used PostgreSQL.",
      // Not on the resume: dropped, so this becomes "unverified".
      resumeEvidence: [technologies("PostgreSQL")],
    },
    {
      requirement: "Git",
      postingExcerpt: "Familiarity with Git.",
      assessment: "demonstrated",
      explanation: "You list Git in your skills.",
      resumeEvidence: [{ section: "skills", itemId: gitId, bulletId: null, field: "name", quote: "Git" }],
    },
    {
      // Not in the posting: dropped.
      requirement: "Kubernetes",
      postingExcerpt: "Experience with Kubernetes",
      assessment: "missing",
      explanation: "Your resume doesn't mention Kubernetes.",
      resumeEvidence: [],
    },
    {
      requirement: "Automated testing",
      postingExcerpt: "Experience with automated testing.",
      assessment: "missing",
      explanation: "Your resume doesn't mention automated testing.",
      resumeEvidence: [],
    },
  ],
});

it("requires a sign-in", async () => {
  expect((await api.request(`/api/jobs/${jobId}/comparison`, { method: "POST" })).status).toBe(401);
});

it("returns the latest comparison without calling OpenAI when it's current", async () => {
  const res = await compare();
  expect(res.status).toBe(200);
  expect((await dataOf(res)).comparison).toMatchObject({
    resumeVersion: 2,
    outOfDate: false,
    result: { fitLabel: "good" },
  });
  expect(ai).not.toHaveBeenCalled();
});

it("returns 404 for another student's job or an unknown ID, and 400 for a malformed ID", async () => {
  expect((await compare(jobId, api.janeId)).status).toBe(404);
  expect((await compare(randomUUID())).status).toBe(404);
  expect((await compare("not-a-uuid")).status).toBe(400);
  expect(ai).not.toHaveBeenCalled();
});

// The tests below change John's resume, so they run in this order.

it("saves a checked comparison of the current resume, and returns it on a repeat", async () => {
  await changeResume();
  const current = (await Resume.findByPk(resumeId))!;
  answerWith(sample());
  const res = await compare();
  expect(res.status).toBe(201);
  const first = await dataOf(res);
  const { comparison } = first;
  expect(comparison).toMatchObject({ resumeVersion: current.version, outOfDate: false, result: { fitLabel: "good" } });
  expect(comparison.result.requirements.map(({ requirement, assessment }) => `${requirement}: ${assessment}`)).toEqual([
    "React: demonstrated",
    "SQL: unverified",
    "Git: demonstrated",
    "Automated testing: missing",
  ]);
  expect(comparison.result.requirements[1]).toMatchObject({
    resumeEvidence: [],
    explanation: "Your resume doesn't clearly show this.",
  });

  const saved = (await ResumeAnalysis.findOne({ where: { jobMatchId: jobId }, order: [["createdAt", "DESC"]] }))!;
  expect(saved.get({ plain: true })).toMatchObject({ model: "gpt-test", promptVersion: "comparison-v1" });
  expect(saved.resumeSnapshot).toEqual(current.document);
  expect(saved.resumeSavedAt).toEqual(current.savedAt);

  const repeat = await compare();
  expect(repeat.status).toBe(200);
  expect(await dataOf(repeat)).toEqual(first);
  expect(ai).toHaveBeenCalledTimes(1);
});

it("returns 502 and saves nothing when no requirement checks out", async () => {
  await changeResume();
  const before = await ResumeAnalysis.count({ where: { jobMatchId: jobId } });
  const notInPosting = sample().requirements.filter(({ requirement }) => requirement === "Kubernetes");
  answerWith({ ...sample(), requirements: notInPosting });
  expect((await compare()).status).toBe(502);
  expect(await ResumeAnalysis.count({ where: { jobMatchId: jobId } })).toBe(before);
});

it("saves one comparison when two requests for the same job arrive together", async () => {
  await changeResume();
  const before = await ResumeAnalysis.count({ where: { jobMatchId: jobId } });
  answerWith(sample());
  // Hold the job so both requests reach the save at the same time.
  const pending = await sequelize.transaction(async (transaction: Transaction) => {
    await JobMatch.findByPk(jobId, { lock: true, transaction });
    const requests = [compare(), compare()];
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    return requests;
  });
  const responses = await Promise.all(pending);
  expect(responses.map((res) => res.status).sort()).toEqual([200, 201]);
  expect(await ResumeAnalysis.count({ where: { jobMatchId: jobId } })).toBe(before + 1);
  expect(ai).toHaveBeenCalledTimes(2); // both reached OpenAI, so the save itself had to catch the second
});

it("shows the new comparison's fit label in the job list", async () => {
  const res = await api.request("/api/jobs", { as: api.johnId });
  const { jobs } = ((await res.json()) as { data: { jobs: { id: string; latestComparison: unknown }[] } }).data;
  expect(jobs.find((job) => job.id === jobId)!.latestComparison).toEqual({ fitLabel: "good", outOfDate: false });
});

it("saves a consistent comparison when the resume is saved during the call, marked out of date", async () => {
  await changeResume();
  const before = (await Resume.findByPk(resumeId))!;
  ai.mockImplementation(async () => {
    await changeResume(); // the student saves while OpenAI is answering
    return { answer: sample(), model: "gpt-test" } as never;
  });
  const res = await compare();
  expect(res.status).toBe(201);
  expect((await dataOf(res)).comparison).toMatchObject({ resumeVersion: before.version, outOfDate: true });
  const saved = (await ResumeAnalysis.findOne({ where: { jobMatchId: jobId }, order: [["createdAt", "DESC"]] }))!;
  expect(saved.resumeSnapshot).toEqual(before.document);
});

it("doesn't let a comparison of an older resume bury a newer one", async () => {
  const before = (await Resume.findByPk(resumeId))!;
  const newer = before.version + 1;
  ai.mockImplementation(async () => {
    // A second request compares the newer resume and saves first.
    await changeResume();
    await ResumeAnalysis.create({
      jobMatchId: jobId,
      resumeVersion: newer,
      resumeSavedAt: before.savedAt,
      resumeSnapshot: before.document,
      result: { fitLabel: "insufficient_evidence", summary: "", requirements: [] },
      model: "gpt-test",
      promptVersion: "comparison-v1",
    });
    return { answer: sample(), model: "gpt-test" } as never;
  });
  const count = await ResumeAnalysis.count({ where: { jobMatchId: jobId } });
  const res = await compare();
  expect(res.status).toBe(200);
  expect((await dataOf(res)).comparison.resumeVersion).toBe(newer);
  expect(await ResumeAnalysis.count({ where: { jobMatchId: jobId } })).toBe(count + 1);
});

it("returns 404 and saves nothing when the job is deleted during the call", async () => {
  const other = (await JobMatch.findOne({ where: { resumeId, position: 3 } }))!;
  await changeResume();
  ai.mockImplementation(async () => {
    await JobMatch.destroy({ where: { id: other.id } });
    return { answer: sample(), model: "gpt-test" } as never;
  });
  expect((await compare(other.id)).status).toBe(404);
  expect(await ResumeAnalysis.count({ where: { jobMatchId: other.id } })).toBe(0);
});
