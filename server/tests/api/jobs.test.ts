import { randomUUID } from "node:crypto";
import { JobMatch, Resume, ResumeAnalysis } from "../../src/database/models";
import { type Api, startApi } from "./harness";

let api: Api;

beforeAll(async () => {
  api = await startApi();
});

afterAll(() => api?.stop());

interface JobJson {
  id: string;
  title: string;
  company: string;
  source: string;
  descriptionText?: string;
  latestComparison: { fitLabel: string; outOfDate: boolean } | null;
}

const dataOf = async <T>(res: Response) => ((await res.json()) as { data: T }).data;
const listAs = async (as: string) =>
  dataOf<{ lastJobSearch: unknown; jobs: JobJson[] }>(await api.request("/api/jobs", { as }));
const johnsJobs = async () => (await listAs(api.johnId)).jobs;

it("requires a sign-in", async () => {
  expect((await api.request("/api/jobs")).status).toBe(401);
  expect((await api.request(`/api/jobs/${randomUUID()}`)).status).toBe(401);
});

describe("GET /api/jobs", () => {
  it("lists the latest search's jobs in order with their fit labels", async () => {
    const res = await api.request("/api/jobs", { as: api.johnId });
    expect(res.status).toBe(200);
    const { lastJobSearch, jobs } = await dataOf<{ lastJobSearch: unknown; jobs: JobJson[] }>(res);
    expect(lastJobSearch).toEqual({
      searchedAt: "2026-10-01T18:30:00.000Z",
      filters: { roleLevel: "internship", location: "US", openToRemote: true },
    });
    expect(jobs.map(({ company, title }) => `${title} at ${company}`)).toEqual([
      "Software Engineering Intern at Acme Health",
      "Data Analyst Intern at Northwind",
      "Junior Web Developer at Brightline",
    ]);
    expect(jobs.map((job) => job.source)).toEqual(["demo", "demo", "demo"]);
    expect(jobs.map((job) => job.latestComparison)).toEqual([
      { fitLabel: "good", outOfDate: false },
      { fitLabel: "partial", outOfDate: false },
      { fitLabel: "good", outOfDate: false },
    ]);
    expect(jobs[0]).not.toHaveProperty("descriptionText");
  });

  it("returns no search before the student has searched", async () => {
    expect(await listAs(api.janeId)).toEqual({ lastJobSearch: null, jobs: [] });
  });

  it("returns 404 before setup", async () => {
    expect((await api.request("/api/jobs", { as: randomUUID() })).status).toBe(404);
  });
});

describe("GET /api/jobs/:id", () => {
  it("returns the job with its latest comparison and the resume it compared", async () => {
    const [first] = await johnsJobs();
    const res = await api.request(`/api/jobs/${first!.id}`, { as: api.johnId });
    expect(res.status).toBe(200);
    const { job, comparison } = await dataOf<{
      job: JobJson;
      comparison: { result: { fitLabel: string }; resumeSavedAt: string; resumeSnapshot: { contact: { fullName: string } }; outOfDate: boolean };
    }>(res);
    expect(job).toMatchObject({
      id: first!.id,
      title: "Software Engineering Intern",
      source: "demo",
      searchedAt: "2026-10-01T18:30:00.000Z",
    });
    expect(job).not.toHaveProperty("resumeId");
    expect(comparison).not.toHaveProperty("model");
    expect(job.descriptionText).toEqual(expect.any(String));
    expect(comparison).toMatchObject({
      result: { fitLabel: "good" },
      resumeSavedAt: "2026-10-01T18:14:00.000Z",
      outOfDate: false,
    });
    expect(comparison.resumeSnapshot.contact.fullName).toBe("John Doe");
  });

  it("returns 404 for another student's job or an unknown ID, and 400 for a malformed ID", async () => {
    const [first] = await johnsJobs();
    expect((await api.request(`/api/jobs/${first!.id}`, { as: api.janeId })).status).toBe(404);
    expect((await api.request(`/api/jobs/${randomUUID()}`, { as: api.johnId })).status).toBe(404);
    expect((await api.request("/api/jobs/not-a-uuid", { as: api.johnId })).status).toBe(400);
  });
});

// These change John's data, so they run last.
describe("after John's data changes", () => {
  it("uses the newest comparison", async () => {
    const [first] = await johnsJobs();
    const seeded = await ResumeAnalysis.findOne({ where: { jobMatchId: first!.id } });
    const { id: _id, createdAt: _createdAt, ...copy } = seeded!.get({ plain: true });
    await ResumeAnalysis.create({ ...copy, result: { ...copy.result, fitLabel: "strong" } });
    expect((await johnsJobs())[0]!.latestComparison).toEqual({ fitLabel: "strong", outOfDate: false });
    const res = await api.request(`/api/jobs/${first!.id}`, { as: api.johnId });
    expect((await dataOf<{ comparison: { result: { fitLabel: string } } }>(res)).comparison.result.fitLabel).toBe("strong");
  });

  it("lists only the latest search, not older ones", async () => {
    const resume = await Resume.findOne({ where: { studentId: api.johnId } });
    await JobMatch.create({
      resumeId: resume!.id,
      batchId: randomUUID(),
      position: 1,
      source: "demo",
      title: "Old Search Intern",
      company: "Elsewhere",
      sourceUrl: "https://example.com/jobs/old",
      descriptionText: "An older posting.",
      searchedAt: new Date("2026-09-01T12:00:00Z"),
    });
    expect((await johnsJobs()).map((job) => job.title)).not.toContain("Old Search Intern");
  });

  it("marks comparisons out of date after the resume changes", async () => {
    await Resume.increment("version", { where: { studentId: api.johnId } });
    const jobs = await johnsJobs();
    expect(jobs.every((job) => job.latestComparison?.outOfDate)).toBe(true);
    const res = await api.request(`/api/jobs/${jobs[0]!.id}`, { as: api.johnId });
    expect((await dataOf<{ comparison: { outOfDate: boolean } }>(res)).comparison.outOfDate).toBe(true);
  });

  it("shows a job that hasn't been compared yet with no comparison", async () => {
    const resume = await Resume.findOne({ where: { studentId: api.johnId } });
    const uncompared = await JobMatch.create({
      resumeId: resume!.id,
      batchId: resume!.lastJobSearch!.batchId,
      position: 4,
      source: "demo",
      title: "QA Intern",
      company: "Acme Health",
      sourceUrl: "https://example.com/jobs/qa-intern",
      descriptionText: "A posting with no comparison yet.",
      searchedAt: new Date("2026-10-01T18:30:00Z"),
    });
    expect((await johnsJobs()).find((job) => job.id === uncompared.id)?.latestComparison).toBeNull();
    const res = await api.request(`/api/jobs/${uncompared.id}`, { as: api.johnId });
    expect((await dataOf<{ comparison: unknown }>(res)).comparison).toBeNull();
  });
});
