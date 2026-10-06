import { randomUUID } from "node:crypto";

// Three test boards stand in for the employer list.
jest.mock("../../src/config/employers", () => ({
  employers: jest.requireActual("../fixtures/jobBoards").testEmployers,
}));

import { JobMatch, Resume } from "../../src/database/models";
import { ashbyBoard, boardUrls, greenhouseJob, greenhouseList, leverPostings } from "../fixtures/jobBoards";
import { type Api, startApi } from "./harness";

// Saved responses stand in for the job boards; tests never download real ones. The app itself is still reached.
const realFetch = global.fetch;
const savedReplies: Record<string, unknown> = {
  [boardUrls.greenhouse]: greenhouseList,
  [boardUrls.greenhouseJob(101)]: greenhouseJob,
  [boardUrls.greenhouseJob(102)]: { ...greenhouseList.jobs[1], content: "&lt;p&gt;Lead the platform team.&lt;/p&gt;" },
  [boardUrls.greenhouseJob(104)]: { ...greenhouseList.jobs[3], content: "&lt;p&gt;Plan campaigns.&lt;/p&gt;" },
  [boardUrls.lever]: leverPostings,
  [boardUrls.ashby]: ashbyBoard,
};
let replies = savedReplies;
const boardFetch = jest.spyOn(global, "fetch").mockImplementation(async (input, init) => {
  const url = String(input);
  if (url.startsWith("http://127.0.0.1")) return realFetch(input, init);
  const reply = replies[url];
  if (reply instanceof Error) throw reply;
  return reply === undefined ? new Response("Not found", { status: 404 }) : Response.json(reply);
});
const boardsRequested = () =>
  boardFetch.mock.calls.map(([input]) => String(input)).filter((url) => !url.startsWith("http://127.0.0.1"));

let api: Api;

beforeAll(async () => {
  api = await startApi();
});

beforeEach(() => {
  replies = savedReplies;
  boardFetch.mockClear();
});

afterAll(() => api?.stop());

interface ListJson {
  lastJobSearch: { searchedAt: string; filters: unknown } | null;
  jobs: { id: string; position: number; title: string; company: string; source: string; latestComparison: unknown }[];
}

const search = (as = api.johnId, body?: unknown) => api.request("/api/jobs/search", { method: "POST", as, body });
const dataOf = async (res: Response) => ((await res.json()) as { data: ListJson }).data;
const titles = ({ jobs }: ListJson) => jobs.map(({ title, company }) => `${title} at ${company}`);
const resumeOf = async (studentId: string) => (await Resume.findOne({ where: { studentId } }))!;

it("requires a sign-in", async () => {
  expect((await api.request("/api/jobs/search", { method: "POST" })).status).toBe(401);
});

it("rejects invalid filters", async () => {
  for (const body of [
    { roleLevel: "senior" },
    { location: "" },
    { location: "x".repeat(101) },
    { openToRemote: "yes" },
    { extra: true },
  ]) {
    expect((await search(api.johnId, body)).status).toBe(400);
  }
  expect(boardsRequested()).toEqual([]);
});

it("returns 404 before setup", async () => {
  expect((await search(randomUUID())).status).toBe(404);
});

it("saves the best jobs as the latest search, with filters from the profile", async () => {
  const before = await resumeOf(api.johnId);
  const res = await search();
  expect(res.status).toBe(201);
  const data = await dataOf(res);
  expect(data.lastJobSearch!.filters).toEqual({ roleLevel: "internship", location: "US", openToRemote: true });
  // London and the unlisted, non-US, and textless jobs are left out; the senior job ranks sixth. The entry-level
  // job still makes the list after the internships.
  expect(titles(data)).toEqual([
    "Software Engineering Intern (Summer 2027) at Acme Health",
    "Data Analyst Intern at Northwind",
    "Product Design Intern at Brightline",
    "Marketing Intern at Acme Health",
    "Junior Web Developer at Brightline",
  ]);
  expect(data.jobs.map((job) => [job.position, job.source, job.latestComparison])).toEqual([
    [1, "greenhouse", null],
    [2, "lever", null],
    [3, "ashby", null],
    [4, "greenhouse", null],
    [5, "ashby", null],
  ]);
  // Greenhouse posting text is downloaded only for the candidates, never for the London job.
  expect(boardsRequested().filter((url) => url.includes("/jobs/"))).toEqual([
    boardUrls.greenhouseJob(101),
    boardUrls.greenhouseJob(104),
    boardUrls.greenhouseJob(102),
  ]);

  const resume = await resumeOf(api.johnId);
  expect(resume.lastJobSearch).toMatchObject({ resumeVersion: before.version, resultCount: 5 });
  expect(resume.version).toBe(before.version);
  const saved = await JobMatch.findByPk(data.jobs[0]!.id);
  expect(saved).toMatchObject({ batchId: resume.lastJobSearch!.batchId, resumeId: resume.id });
  expect(saved!.descriptionText).toContain("Build tools for clinics with React & SQL.");
  // The previous search's jobs stay, since comparisons refer to them.
  expect(await JobMatch.count({ where: { resumeId: resume.id, batchId: before.lastJobSearch!.batchId } })).toBe(3);

  expect(await dataOf(await api.request("/api/jobs", { as: api.johnId }))).toEqual(data);
});

it("saves the results only to the searching student's resume", async () => {
  const johnsSearch = (await resumeOf(api.johnId)).lastJobSearch;
  const res = await search(api.janeId);
  expect(res.status).toBe(201);
  const data = await dataOf(res);
  // Jane targets data analysis and isn't open to remote; the senior job fills the last place.
  expect(data.lastJobSearch!.filters).toEqual({ roleLevel: "internship", location: "US", openToRemote: false });
  expect(titles(data)).toEqual([
    "Data Analyst Intern at Northwind",
    "Software Engineering Intern (Summer 2027) at Acme Health",
    "Product Design Intern at Brightline",
    "Senior Software Engineer at Acme Health",
  ]);
  const janes = await resumeOf(api.janeId);
  expect(await JobMatch.count({ where: { resumeId: janes.id } })).toBe(4);
  expect((await resumeOf(api.johnId)).lastJobSearch).toEqual(johnsSearch);
});

it("uses the filters sent", async () => {
  const res = await search(api.johnId, { location: "Washington, DC", openToRemote: false });
  expect(res.status).toBe(201);
  const data = await dataOf(res);
  expect(data.lastJobSearch!.filters).toEqual({
    roleLevel: "internship",
    location: "Washington, DC",
    openToRemote: false,
  });
  expect(titles(data)).toEqual(["Data Analyst Intern at Northwind"]);
});

it("replaces a job whose posting text fails to download with the next best", async () => {
  replies = { ...savedReplies };
  delete replies[boardUrls.greenhouseJob(101)];
  const res = await search();
  expect(res.status).toBe(201);
  expect(titles(await dataOf(res))).toEqual([
    "Data Analyst Intern at Northwind",
    "Product Design Intern at Brightline",
    "Marketing Intern at Acme Health",
    "Junior Web Developer at Brightline",
    "Senior Software Engineer at Acme Health",
  ]);
});

it("skips a board that fails, and a posting that fails or has no text", async () => {
  replies = {
    ...savedReplies,
    [boardUrls.ashby]: new TypeError("fetch failed"),
    [boardUrls.greenhouseJob(104)]: { content: "&lt;p&gt; &lt;/p&gt;" },
  };
  delete replies[boardUrls.greenhouseJob(102)];
  const res = await search();
  expect(res.status).toBe(201);
  expect(titles(await dataOf(res))).toEqual([
    "Software Engineering Intern (Summer 2027) at Acme Health",
    "Data Analyst Intern at Northwind",
  ]);
});

it("saves an empty search when no job matches", async () => {
  const res = await search(api.johnId, { location: "Antarctica" });
  expect(res.status).toBe(201);
  expect((await dataOf(res)).jobs).toEqual([]);
  expect((await resumeOf(api.johnId)).lastJobSearch).toMatchObject({ resultCount: 0 });
});

it("returns 502 and keeps the previous search when every board fails", async () => {
  const before = await dataOf(await api.request("/api/jobs", { as: api.johnId }));
  replies = { [boardUrls.lever]: new TypeError("fetch failed") };
  const res = await search();
  expect(res.status).toBe(502);
  expect(await dataOf(await api.request("/api/jobs", { as: api.johnId }))).toEqual(before);
});
