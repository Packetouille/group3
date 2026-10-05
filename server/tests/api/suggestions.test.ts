import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";
import { sequelize } from "../../src/database";
import { Note, Resume, Suggestion } from "../../src/database/models";
import type { ResumeDocument } from "../../src/schemas/resume";
import type { SuggestionChange } from "../../src/schemas/suggestion";
import { type Api, startApi } from "./harness";

let api: Api;
let resumeId: string;
let noteId: string;
let doc: ResumeDocument;

beforeAll(async () => {
  api = await startApi();
  const resume = (await Resume.findOne({ where: { studentId: api.johnId } }))!;
  resumeId = resume.id;
  doc = resume.document;
  noteId = (await Note.create({ resumeId, category: "project", body: "I worked on my projects." })).id;
});

afterAll(() => api?.stop());

interface ResumeJson {
  document: ResumeDocument;
  version: number;
}

const dataOf = async <T>(res: Response) => ((await res.json()) as { data: T }).data;
const accept = (id: string, body?: unknown, as = api.johnId) =>
  api.request(`/api/suggestions/${id}/accept`, { method: "POST", body, as });
const dismiss = (id: string, as = api.johnId) => api.request(`/api/suggestions/${id}/dismiss`, { method: "POST", as });
const johnNow = async () => (await Resume.findByPk(resumeId))!;
const statusOf = async (id: string) => (await Suggestion.findByPk(id))!.status;

// A pending suggestion of John's, as suggestion generation would save it.
const suggest = async (change: SuggestionChange) =>
  (
    await Suggestion.create({
      noteId,
      title: "Test suggestion",
      rationale: "Because.",
      evidence: [{ noteId, excerpt: "I worked on my projects." }],
      baseResumeVersion: (await johnNow()).version,
      ...change,
    })
  ).id;

const tracker = () => doc.projects[0]!;
const helpDesk = () => doc.experience[0]!;
const appendBullet = (text = "Designed the database schema.") =>
  suggest({
    operation: "append_bullet",
    target: { section: "experience", itemId: helpDesk().id },
    beforeValue: null,
    proposedValue: { id: randomUUID(), text },
  });
const setLocation = (beforeValue = "Baltimore, MD") =>
  suggest({
    operation: "set_field",
    target: { section: "contact", field: "location" },
    beforeValue,
    proposedValue: "Towson, MD",
  });

// Holds a row so both requests are waiting on it at the same time, then lets them go.
const together = (hold: (transaction: Transaction) => Promise<unknown>, send: () => Promise<Response>[]) =>
  sequelize.transaction(async (transaction) => {
    await hold(transaction);
    const requests = send();
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    return requests;
  });

it("requires a sign-in", async () => {
  const id = randomUUID();
  expect((await api.request(`/api/suggestions/${id}/accept`, { method: "POST" })).status).toBe(401);
  expect((await api.request(`/api/suggestions/${id}/dismiss`, { method: "POST" })).status).toBe(401);
});

describe("accepting", () => {
  it("applies the seeded suggestion and returns the new resume; repeating it returns the same result", async () => {
    const seeded = (await Suggestion.findOne({ where: { title: "Clarify your contribution" } }))!;
    const res = await accept(seeded.id);
    expect(res.status).toBe(200);
    const resume = await dataOf<ResumeJson>(res);
    expect(resume.version).toBe(3);
    expect(resume.document.projects[0]!.bullets[0]).toEqual({
      id: tracker().bullets[0]!.id,
      text: seeded.proposedValue,
    });
    expect((await Suggestion.findByPk(seeded.id))!.get({ plain: true })).toMatchObject({
      status: "accepted",
      approvedValue: seeded.proposedValue,
      appliedResumeVersion: 3,
      reviewedAt: expect.any(Date),
    });

    const repeat = await accept(seeded.id);
    expect(repeat.status).toBe(200);
    expect(await dataOf<ResumeJson>(repeat)).toEqual(resume);
    expect((await dismiss(seeded.id)).status).toBe(409);
  });

  it("saves the student's edited text in place of the proposal and keeps the server's IDs", async () => {
    const id = await appendBullet();
    const proposed = (await Suggestion.findByPk(id))!.proposedValue as { id: string };
    const res = await accept(id, { editedText: "  Kept the help desk's ticket log up to date.  " });
    expect(res.status).toBe(200);
    const bullets = (await dataOf<ResumeJson>(res)).document.experience[0]!.bullets;
    expect(bullets.at(-1)).toEqual({ id: proposed.id, text: "Kept the help desk's ticket log up to date." });
    expect(await statusOf(id)).toBe("edited");
  });

  it("returns 409 and leaves the suggestion pending when the target changed or the list is full", async () => {
    const before = (await johnNow()).version;
    const stale = await setLocation("Somewhere else");
    expect((await accept(stale)).status).toBe(409);
    expect(await statusOf(stale)).toBe("pending");

    const skills = Array.from({ length: 50 }, (_, index) => ({ id: randomUUID(), name: `Skill ${index}` }));
    await Resume.update({ document: { ...(await johnNow()).document, skills } }, { where: { id: resumeId } });
    const full = await suggest({
      operation: "add_item",
      target: { section: "skills" },
      beforeValue: null,
      proposedValue: { id: randomUUID(), name: "Git" },
    });
    expect((await accept(full)).status).toBe(409);
    expect(await statusOf(full)).toBe("pending");
    expect((await johnNow()).version).toBe(before);
  });

  it("returns 400 for an edit that doesn't fit, and keeps the suggestion pending", async () => {
    const id = await setLocation((await johnNow()).document.contact.location);
    expect((await accept(id, { editedText: "x".repeat(201) })).status).toBe(400);
    expect((await accept(id, { editedText: "   " })).status).toBe(400);
    expect((await accept(id, { editedText: "Towson", extra: true })).status).toBe(400);
    expect(await statusOf(id)).toBe("pending");
  });

  it("applies two simultaneous accepts of the same suggestion once", async () => {
    const id = await appendBullet("Trained two new help desk assistants.");
    const before = await johnNow();
    const pending = await together(
      (transaction) => Resume.findByPk(resumeId, { lock: true, transaction }),
      () => [accept(id), accept(id)]
    );
    expect((await Promise.all(pending)).map((res) => res.status)).toEqual([200, 200]);
    const after = await johnNow();
    expect(after.version).toBe(before.version + 1);
    const added = after.document.experience[0]!.bullets.filter(
      (bullet) => bullet.text === "Trained two new help desk assistants."
    );
    expect(added).toHaveLength(1);
  });
});

describe("accepting and dismissing at the same time", () => {
  it("keeps both of two different suggestions accepted at once", async () => {
    const first = await appendBullet("Set up laptops for new staff.");
    const second = await appendBullet("Wrote a help desk FAQ.");
    const before = await johnNow();
    const pending = await together(
      (transaction) => Resume.findByPk(resumeId, { lock: true, transaction }),
      () => [accept(first), accept(second)]
    );
    expect((await Promise.all(pending)).map((res) => res.status)).toEqual([200, 200]);
    const after = await johnNow();
    expect(after.version).toBe(before.version + 2);
    const texts = after.document.experience[0]!.bullets.map((bullet) => bullet.text);
    expect(texts).toEqual(expect.arrayContaining(["Set up laptops for new staff.", "Wrote a help desk FAQ."]));
  });

  it("lets only one of a simultaneous accept and dismiss through", async () => {
    const id = await appendBullet("Ran the help desk's weekend shift.");
    const pending = await together(
      (transaction) => Suggestion.findByPk(id, { lock: true, transaction }),
      () => [accept(id), dismiss(id)]
    );
    const statuses = (await Promise.all(pending)).map((res) => res.status);
    const status = await statusOf(id);
    expect(statuses).toEqual(status === "accepted" ? [200, 409] : [409, 200]);
  });
});

describe("dismissing", () => {
  it("records the dismissal without touching the resume; repeating it returns the same result", async () => {
    const id = await setLocation((await johnNow()).document.contact.location);
    const before = await johnNow();
    const res = await dismiss(id);
    expect(res.status).toBe(200);
    expect((await dataOf<{ suggestion: { status: string } }>(res)).suggestion.status).toBe("dismissed");
    expect((await johnNow()).version).toBe(before.version);
    expect((await dismiss(id)).status).toBe(200);
    expect((await accept(id)).status).toBe(409);
  });
});

it("returns 404 for another student's suggestion or an unknown ID, and 400 for a malformed ID", async () => {
  const id = await appendBullet();
  expect((await accept(id, undefined, api.janeId)).status).toBe(404);
  expect((await dismiss(id, api.janeId)).status).toBe(404);
  expect((await accept(randomUUID())).status).toBe(404);
  expect((await dismiss("not-a-uuid")).status).toBe(400);
  expect(await statusOf(id)).toBe("pending");
});
