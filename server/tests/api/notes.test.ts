import { randomUUID } from "node:crypto";
import { sequelize } from "../../src/database";
import { Note, Resume } from "../../src/database/models";
import { type Api, startApi } from "./harness";

let api: Api;
let johnResumeId: string;

beforeAll(async () => {
  api = await startApi();
  johnResumeId = (await Resume.findOne({ where: { studentId: api.johnId } }))!.id;
});

afterAll(() => api?.stop());

interface NoteJson {
  id: string;
  parentNoteId: string | null;
  category: string;
  body: string;
  followUpQuestion: string | null;
  followUpSkippedAt: string | null;
  generatedAt: string | null;
}

const noteOf = async (res: Response) => ((await res.json()) as { data: { note: NoteJson } }).data.note;

const post = (path: string, as?: string, body?: unknown) => api.request(path, { method: "POST", body, as });
const answer = (id: string, as = api.johnId, body: unknown = { category: "project", body: "Two classmates; I did the database." }) =>
  post(`/api/notes/${id}/answer`, as, body);
const skip = (id: string, as = api.johnId) => post(`/api/notes/${id}/skip`, as);

// A note of John's with an open follow-up question, as suggestion generation leaves it.
const askJohn = async () =>
  (
    await Note.create({
      resumeId: johnResumeId,
      category: "project",
      body: "I finished a group project.",
      followUpQuestion: "Which parts did you build?",
      generatedAt: new Date(),
      model: "test",
      promptVersion: "test-v1",
    })
  ).id;

const isOpen = async (id: string) => {
  const note = await Note.findByPk(id);
  return note!.followUpSkippedAt === null && (await Note.count({ where: { parentNoteId: id } })) === 0;
};

it("requires a sign-in", async () => {
  const id = randomUUID();
  for (const path of ["/api/notes", `/api/notes/${id}/answer`, `/api/notes/${id}/skip`]) {
    expect((await post(path, undefined, { category: "other", body: "Hi" })).status).toBe(401);
  }
});

describe("POST /api/notes", () => {
  it("saves the note, ready for suggestions", async () => {
    const res = await post("/api/notes", api.janeId, { category: "course", body: "  I finished Statistics 101.  " });
    expect(res.status).toBe(201);
    expect(await noteOf(res)).toMatchObject({
      parentNoteId: null,
      category: "course",
      body: "I finished Statistics 101.",
      followUpQuestion: null,
      generatedAt: null,
    });
  });

  it("rejects an invalid note", async () => {
    const janeResume = await Resume.findOne({ where: { studentId: api.janeId } });
    const before = await Note.count({ where: { resumeId: janeResume!.id } });
    const bodies = [
      undefined,
      { body: "No category" },
      { category: "hobby", body: "Unknown category" },
      { category: "other", body: "   " },
      { category: "other", body: "x".repeat(10_001) },
      { category: "other", body: "Mine", resumeId: johnResumeId },
    ];
    for (const body of bodies) expect((await post("/api/notes", api.janeId, body)).status).toBe(400);
    expect(await Note.count({ where: { resumeId: janeResume!.id } })).toBe(before);
  });

  it("returns 404 before setup", async () => {
    expect((await post("/api/notes", randomUUID(), { category: "other", body: "Hi" })).status).toBe(404);
  });
});

describe("answering and skipping a follow-up question", () => {
  it("saves the answer as a new note linked to the question", async () => {
    const question = await askJohn();
    const res = await answer(question, api.johnId, { category: "work", body: "  I built the search.  " });
    expect(res.status).toBe(201);
    expect(await noteOf(res)).toMatchObject({
      parentNoteId: question,
      category: "work",
      body: "I built the search.",
      followUpQuestion: null,
    });
    expect((await answer(question)).status).toBe(409);
    expect((await skip(question)).status).toBe(409);
  });

  it("records a skip", async () => {
    const question = await askJohn();
    const res = await skip(question);
    expect(res.status).toBe(200);
    expect((await noteOf(res)).followUpSkippedAt).toEqual(expect.any(String));
    expect((await skip(question)).status).toBe(409);
    expect((await answer(question)).status).toBe(409);
  });

  it("returns 409 for a note without a question", async () => {
    const note = await Note.create({ resumeId: johnResumeId, category: "other", body: "No question here." });
    expect((await answer(note.id)).status).toBe(409);
    expect((await skip(note.id)).status).toBe(409);
  });

  it("returns 404 for another student's note or an unknown ID, and 400 for bad input", async () => {
    const question = await askJohn();
    expect((await answer(question, api.janeId)).status).toBe(404);
    expect((await skip(question, api.janeId)).status).toBe(404);
    expect((await answer(randomUUID())).status).toBe(404);
    expect((await skip("not-a-uuid")).status).toBe(400);
    expect((await answer(question, api.johnId, { category: "project", body: "" })).status).toBe(400);
    expect(await isOpen(question)).toBe(true);
  });

  it("lets only one of a simultaneous answer and skip through", async () => {
    const question = await askJohn();
    // Hold the question so both requests are waiting on it at the same time.
    const pending = await sequelize.transaction(async (transaction) => {
      await Note.findOne({ where: { id: question }, lock: true, transaction });
      const requests = [answer(question), skip(question)];
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      return requests;
    });
    const statuses = (await Promise.all(pending)).map((res) => res.status);
    expect(statuses.filter((status) => status === 409)).toHaveLength(1);
    const skipped = (await Note.findByPk(question))!.followUpSkippedAt !== null;
    const answered = (await Note.count({ where: { parentNoteId: question } })) > 0;
    expect(skipped).not.toBe(answered);
  });
});
