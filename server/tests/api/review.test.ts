import { randomUUID } from "node:crypto";
import { Note, Resume } from "../../src/database/models";
import { type Api, startApi } from "./harness";

let api: Api;

beforeAll(async () => {
  api = await startApi();
});

afterAll(() => api?.stop());

interface ReviewJson {
  count: number;
  suggestions: { title: string; operation: string; beforeValue: unknown; note: { category: string; body: string } }[];
  questions: { id: string; followUpQuestion: string }[];
  waitingNotes: { body: string }[];
}

const reviewOf = async (as: string) =>
  ((await (await api.request("/api/review", { as })).json()) as { data: ReviewJson }).data;

it("requires a sign-in, and a profile", async () => {
  expect((await api.request("/api/review")).status).toBe(401);
  expect((await api.request("/api/review", { as: randomUUID() })).status).toBe(404);
});

it("shows John's pending suggestion with its note and his open question (Review 2)", async () => {
  const review = await reviewOf(api.johnId);
  expect(review.count).toBe(2);
  expect(review.suggestions).toHaveLength(1);
  expect(review.suggestions[0]).toMatchObject({
    title: "Clarify your contribution",
    operation: "replace_bullet",
    beforeValue: "Built an inventory web app for a class project.",
    note: { category: "project", body: expect.stringContaining("I finished our Campus Inventory Tracker") },
  });
  expect(review.questions.map((question) => question.followUpQuestion)).toEqual([
    "Did you build this alone or with a team, and which parts were yours?",
  ]);
  expect(review.waitingNotes).toEqual([]);
  expect(review.suggestions[0]!.note).not.toHaveProperty("model");
  expect(review.questions[0]).not.toHaveProperty("resumeId");
});

// The tests below change Jane's and John's data, so they run in this order.

it("shows an empty review for Jane", async () => {
  expect(await reviewOf(api.janeId)).toEqual({ count: 0, suggestions: [], questions: [], waitingNotes: [] });
});

it("lists a new note as waiting for suggestions without counting it", async () => {
  const resume = await Resume.findOne({ where: { studentId: api.janeId } });
  await Note.create({ resumeId: resume!.id, category: "work", body: "I started at the library help desk." });
  const review = await reviewOf(api.janeId);
  expect(review.waitingNotes.map((note) => note.body)).toEqual(["I started at the library help desk."]);
  expect(review.count).toBe(0);
});

it("drops a question once it's answered, and lists the answer as waiting for suggestions", async () => {
  const resume = await Resume.findOne({ where: { studentId: api.johnId } });
  const question = await Note.create({
    resumeId: resume!.id,
    category: "work",
    body: "I fixed the printers in the library.",
    followUpQuestion: "How many printers?",
    generatedAt: new Date(),
    model: "test",
    promptVersion: "test-v1",
  });
  expect((await reviewOf(api.johnId)).count).toBe(3);
  const body = { category: "work", body: "All twelve on the second floor." };
  expect((await api.request(`/api/notes/${question.id}/answer`, { method: "POST", body, as: api.johnId })).status).toBe(201);
  const review = await reviewOf(api.johnId);
  expect(review.questions.map((q) => q.id)).not.toContain(question.id);
  expect(review.waitingNotes.map((note) => note.body)).toEqual(["All twelve on the second floor."]);
  expect(review.count).toBe(2);
});

it("drops a question once it's skipped", async () => {
  const [question] = (await reviewOf(api.johnId)).questions;
  expect((await api.request(`/api/notes/${question!.id}/skip`, { method: "POST", as: api.johnId })).status).toBe(200);
  const review = await reviewOf(api.johnId);
  expect(review.questions).toEqual([]);
  expect(review.count).toBe(1);
});
