import { randomUUID } from "node:crypto";
import { sequelize } from "../../src/database";
import { Resume } from "../../src/database/models";
import { emptyResumeDocument, type ResumeDocument } from "../../src/schemas/resume";
import { type Api, startApi } from "./harness";

let api: Api;

beforeAll(async () => {
  api = await startApi();
});

afterAll(() => api?.stop());

interface ResumeJson {
  document: ResumeDocument;
  version: number;
  savedAt: string;
}

const resumeOf = async (res: Response) => ((await res.json()) as { data: ResumeJson }).data;

const load = (as: string) => api.request("/api/resume", { as });
const save = (as: string, body: unknown) => api.request("/api/resume", { method: "PUT", body, as });
const janeNow = async () => resumeOf(await load(api.janeId));

// A signed-in ID with no profile or resume.
const newUser = randomUUID();

it("requires a sign-in", async () => {
  expect((await api.request("/api/resume")).status).toBe(401);
  expect((await api.request("/api/resume", { method: "PUT", body: {} })).status).toBe(401);
});

describe("GET /api/resume", () => {
  it("returns the student's resume with its version and save time", async () => {
    const res = await load(api.johnId);
    expect(res.status).toBe(200);
    const resume = await resumeOf(res);
    expect(resume).toMatchObject({ version: 2, savedAt: "2026-10-01T18:14:00.000Z" });
    expect(resume.document.contact.fullName).toBe("John Doe");
  });

  it("returns 404 before setup", async () => {
    expect((await load(newUser)).status).toBe(404);
  });
});

describe("PUT /api/resume", () => {
  it("saves the document as the next version", async () => {
    const before = await janeNow();
    const document = { ...before.document, contact: { ...before.document.contact, location: "Baltimore, MD" } };
    const res = await save(api.janeId, { document, version: before.version });
    expect(res.status).toBe(200);
    const saved = await resumeOf(res);
    expect(saved).toMatchObject({ document, version: before.version + 1 });
    expect(Date.parse(saved.savedAt)).toBeGreaterThan(Date.parse(before.savedAt));
    expect(await janeNow()).toEqual(saved);
    expect((await resumeOf(await load(api.johnId))).version).toBe(2);
  });

  it("returns 409 for an outdated version and keeps the newer save", async () => {
    const before = await janeNow();
    expect((await save(api.janeId, { document: before.document, version: before.version })).status).toBe(200);
    const res = await save(api.janeId, { document: emptyResumeDocument(), version: before.version });
    expect(res.status).toBe(409);
    expect(await janeNow()).toMatchObject({ document: before.document, version: before.version + 1 });
  });

  it("applies only one of two saves of the same version", async () => {
    const before = await janeNow();
    const moveTo = (location: string) => ({
      document: { ...before.document, contact: { ...before.document.contact, location } },
      version: before.version,
    });
    // Hold Jane's row so both saves are waiting on it at the same time; a read-then-write save would apply both.
    const pending = await sequelize.transaction(async (transaction) => {
      await Resume.findOne({ where: { studentId: api.janeId }, lock: true, transaction });
      const saves = [save(api.janeId, moveTo("Columbia, MD")), save(api.janeId, moveTo("Laurel, MD"))];
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      return saves;
    });
    const responses = await Promise.all(pending);
    expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
    const winner = await resumeOf(responses.find((res) => res.status === 200)!);
    expect(await janeNow()).toEqual(winner);
    expect(winner.version).toBe(before.version + 1);
  });

  it("rejects an invalid document or version", async () => {
    const before = await janeNow();
    const { document, version } = before;
    const id = randomUUID();
    const bodies = [
      undefined,
      { document },
      { document, version: 0 },
      { document, version: "1" },
      { document, version: 2_147_483_647 },
      { document: { ...document, contact: undefined }, version },
      { document: { ...document, extra: true }, version },
      { document: { ...document, skills: [{ id: "not-a-uuid", name: "SQL" }] }, version },
      { document: { ...document, skills: [{ id, name: "SQL" }, { id, name: "Excel" }] }, version },
      { document, version, studentId: api.johnId },
      { document: { ...document, contact: { ...document.contact, location: "\ud800" } }, version },
    ];
    for (const body of bodies) expect((await save(api.janeId, body)).status).toBe(400);
    expect(await janeNow()).toEqual(before);
  });

  it("returns 404 before setup", async () => {
    expect((await save(newUser, { document: emptyResumeDocument(), version: 1 })).status).toBe(404);
  });
});
