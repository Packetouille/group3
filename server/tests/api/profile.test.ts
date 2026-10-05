import { randomUUID } from "node:crypto";
import { Resume, StudentProfile } from "../../src/database/models";
import { emptyResumeDocument } from "../../src/schemas/resume";
import { type Api, startApi } from "./harness";

let api: Api;

beforeAll(async () => {
  api = await startApi();
});

afterAll(() => api?.stop());

// A signed-in ID with no Auth user behind it, like a token for a deleted account.
const deletedUser = randomUUID();

const profileOf = async (res: Response) =>
  ((await res.json()) as { data: { profile: Record<string, unknown> | null } }).data.profile;

const setUp = (as: string, displayName = "Jane Doe") =>
  api.request("/api/me", { method: "POST", body: { displayName }, as });

const removeJane = () => StudentProfile.destroy({ where: { id: api.janeId } });

it("requires a sign-in", async () => {
  for (const method of ["GET", "POST", "PATCH"]) {
    const body = method === "GET" ? undefined : { displayName: "John Doe" };
    expect((await api.request("/api/me", { method, body })).status).toBe(401);
  }
});

describe("GET /api/me", () => {
  it("returns the student's profile", async () => {
    const res = await api.request("/api/me", { as: api.johnId });
    expect(res.status).toBe(200);
    expect(await profileOf(res)).toMatchObject({
      id: api.johnId,
      displayName: "John Doe",
      targetRole: "Software engineering",
      targetLevel: "internship",
      openToRemote: true,
    });
  });

  it("returns a null profile before setup", async () => {
    await removeJane();
    const res = await api.request("/api/me", { as: api.janeId });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, data: { profile: null } });
  });
});

describe("POST /api/me", () => {
  beforeEach(removeJane);
  afterEach(() => jest.restoreAllMocks());

  it("creates the profile and an empty resume, and a repeat returns the same profile", async () => {
    const first = await setUp(api.janeId, "  Jane Doe ");
    expect(first.status).toBe(201);
    const profile = await profileOf(first);
    expect(profile).toMatchObject({
      id: api.janeId,
      displayName: "Jane Doe",
      targetRole: null,
      targetLevel: "both",
      openToRemote: false,
      onboardingCompletedAt: null,
    });
    const resume = await Resume.findOne({ where: { studentId: api.janeId } });
    expect(resume?.document).toEqual(emptyResumeDocument());
    expect(resume?.version).toBe(1);

    const repeat = await setUp(api.janeId, "Someone Else");
    expect(repeat.status).toBe(200);
    expect(await profileOf(repeat)).toEqual(profile);
    expect(await Resume.count({ where: { studentId: api.janeId } })).toBe(1);
  });

  it("creates one profile when two setups arrive at once", async () => {
    const responses = await Promise.all([setUp(api.janeId), setUp(api.janeId)]);
    const profiles = await Promise.all(responses.map(profileOf));
    expect(responses.map((res) => res.status).sort()).toEqual([200, 201]);
    expect(profiles[0]).toEqual(profiles[1]);
    expect(await StudentProfile.count({ where: { id: api.janeId } })).toBe(1);
    expect(await Resume.count({ where: { studentId: api.janeId } })).toBe(1);
  });

  it("leaves no profile behind when the resume can't be created", async () => {
    jest.spyOn(Resume, "create").mockRejectedValueOnce(new Error("Resume insert failed"));
    expect((await setUp(api.janeId)).status).toBe(500);
    expect(await StudentProfile.count({ where: { id: api.janeId } })).toBe(0);
  });

  it("returns 401 for a token whose Auth user was deleted", async () => {
    expect((await setUp(deletedUser)).status).toBe(401);
    expect(await StudentProfile.count({ where: { id: deletedUser } })).toBe(0);
  });

  it("rejects an invalid body", async () => {
    const bodies = [
      undefined,
      {},
      { displayName: "   " },
      { displayName: "x".repeat(101) },
      { displayName: "Jane\u0000" },
      { displayName: "Jane", id: api.johnId },
    ];
    for (const body of bodies) {
      expect((await api.request("/api/me", { method: "POST", body, as: api.janeId })).status).toBe(400);
    }
    expect(await StudentProfile.count({ where: { id: api.janeId } })).toBe(0);
  });
});

describe("PATCH /api/me", () => {
  const update = (body: unknown, as = api.johnId) => api.request("/api/me", { method: "PATCH", body, as });
  const johnNow = async () => profileOf(await api.request("/api/me", { as: api.johnId }));

  it("changes only the fields sent", async () => {
    const res = await update({ targetRole: "Data science", openToRemote: false });
    expect(res.status).toBe(200);
    expect(await profileOf(res)).toMatchObject({
      displayName: "John Doe",
      targetRole: "Data science",
      targetLevel: "internship",
      openToRemote: false,
    });
    expect(await profileOf(await update({ targetRole: null }))).toMatchObject({ targetRole: null });
    expect(await johnNow()).toMatchObject({ targetRole: null, targetLevel: "internship", openToRemote: false });
  });

  it("records when onboarding was completed and keeps the first time", async () => {
    await removeJane();
    await setUp(api.janeId);
    const finish = async () => (await profileOf(await update({ onboardingComplete: true }, api.janeId)))?.onboardingCompletedAt;
    const completedAt = await finish();
    expect(completedAt).toEqual(expect.any(String));
    expect(await finish()).toBe(completedAt);
  });

  it("returns 404 before setup", async () => {
    expect((await update({ displayName: "Nobody" }, deletedUser)).status).toBe(404);
  });

  it("rejects invalid changes", async () => {
    const bodies = [
      { targetLevel: "senior" },
      { onboardingComplete: false },
      { openToRemote: "yes" },
      { displayName: "" },
      { id: api.janeId },
    ];
    const before = await johnNow();
    for (const body of bodies) expect((await update(body)).status).toBe(400);
    expect(await johnNow()).toEqual(before);
  });
});
