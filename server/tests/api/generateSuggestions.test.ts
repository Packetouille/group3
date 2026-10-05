import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";

// Saved sample answers stand in for OpenAI; tests never make real calls.
jest.mock("../../src/services/ai/openai", () => ({
  ...jest.requireActual("../../src/services/ai/openai"),
  askOpenAI: jest.fn(),
}));

import { sequelize } from "../../src/database";
import { Note, Resume, Suggestion } from "../../src/database/models";
import { askOpenAI } from "../../src/services/ai/openai";
import type { SuggestionsAnswer } from "../../src/services/ai/suggestions";
import type { ResumeDocument } from "../../src/schemas/resume";
import { HttpException } from "../../src/utils/httpExceptions";
import { type Api, startApi } from "./harness";

const ai = jest.mocked(askOpenAI);
let api: Api;
let resumeId: string;
let doc: ResumeDocument;
let version: number;

beforeAll(async () => {
  api = await startApi();
  const resume = (await Resume.findOne({ where: { studentId: api.johnId } }))!;
  resumeId = resume.id;
  doc = resume.document;
  version = resume.version;
});

beforeEach(() => ai.mockReset());

afterAll(() => api?.stop());

interface GeneratedJson {
  note: { id: string; followUpQuestion: string | null; generatedAt: string | null };
  suggestions: { title: string; status: string; operation: string; baseResumeVersion: number }[];
}

const dataOf = async (res: Response) => ((await res.json()) as { data: GeneratedJson }).data;
const generate = (noteId: string, as = api.johnId) =>
  api.request(`/api/notes/${noteId}/suggestions`, { method: "POST", as });
const answerWith = (answer: SuggestionsAnswer) => ai.mockResolvedValue({ answer, model: "gpt-test" } as never);
const addNote = async (body: string) => (await Note.create({ resumeId, category: "project", body })).id;

const tracker = () => doc.projects[0]!;
const zxingNote = "I added barcode scanning to the Campus Inventory Tracker with the ZXing library and SQL.";
type Edit = SuggestionsAnswer["edits"][number];
const edit = (overrides: Partial<Edit>): Edit => ({
  operation: "append_bullet",
  section: "projects",
  itemId: tracker().id,
  bulletId: null,
  field: null,
  text: "Added barcode scanning with the ZXing library.",
  quote: "added barcode scanning to the Campus Inventory Tracker",
  title: "Add a project detail",
  rationale: "Shows a feature you built.",
  ...overrides,
});

it("requires a sign-in", async () => {
  expect((await api.request(`/api/notes/${randomUUID()}/suggestions`, { method: "POST" })).status).toBe(401);
});

it("saves the edits that pass every check and the follow-up question", async () => {
  const noteId = await addNote(zxingNote);
  answerWith({
    edits: [
      edit({}),
      edit({ operation: "add_item", section: "skills", itemId: null, text: "ZXing", quote: "with the ZXing library" }),
    ],
    followUpQuestion: "Which parts of the scanning did you build?",
  });
  const res = await generate(noteId);
  expect(res.status).toBe(201);
  const { note, suggestions } = await dataOf(res);
  expect(note).toMatchObject({ id: noteId, followUpQuestion: "Which parts of the scanning did you build?" });
  expect(note.generatedAt).toEqual(expect.any(String));
  const saved = suggestions.map(({ operation, status, baseResumeVersion: base }) => ({ operation, status, base }));
  expect(saved).toEqual([
    { operation: "append_bullet", status: "pending", base: version },
    { operation: "add_item", status: "pending", base: version },
  ]);
  expect((await Note.findByPk(noteId))!.get({ plain: true })).toMatchObject({
    model: "gpt-test",
    promptVersion: "suggestions-v1",
  });
  expect(ai).toHaveBeenCalledTimes(1);
});

// An answer is cut to three edits, so the five bad ones are split over two notes.
it("drops an invented quote, an unknown target, an invalid value, an added number, and a duplicate skill", async () => {
  const noteId = await addNote(zxingNote);
  answerWith({
    edits: [
      edit({ quote: "I built a mobile app for the library" }),
      edit({ itemId: randomUUID() }),
      edit({ operation: "set_field", field: "context", text: "x".repeat(201) }),
    ],
    followUpQuestion: null,
  });
  expect((await dataOf(await generate(noteId))).suggestions).toEqual([]);

  const second = await addNote(zxingNote);
  answerWith({
    edits: [
      edit({ text: "Added barcode scanning that cut check-in time by 40%." }),
      edit({ operation: "add_item", section: "skills", itemId: null, text: "SQL", quote: "the ZXing library and SQL" }),
    ],
    followUpQuestion: null,
  });
  const res = await generate(second);
  expect(res.status).toBe(201);
  expect((await dataOf(res)).suggestions).toEqual([]);
  expect(await Suggestion.count({ where: { noteId: [noteId, second] } })).toBe(0);
});

it("saves only a question when the note is too vague for an edit", async () => {
  const noteId = await addNote("I worked on my project more this week.");
  answerWith({ edits: [], followUpQuestion: "What did you add to the project?" });
  const { note, suggestions } = await dataOf(await generate(noteId));
  expect(suggestions).toEqual([]);
  expect(note.followUpQuestion).toBe("What did you add to the project?");
});

it("returns the saved result on a repeat, without calling OpenAI again", async () => {
  const noteId = await addNote("I added barcode scanning to the Campus Inventory Tracker last week.");
  answerWith({ edits: [edit({})], followUpQuestion: null });
  const first = await dataOf(await generate(noteId));
  const repeat = await generate(noteId);
  expect(repeat.status).toBe(200);
  expect(await dataOf(repeat)).toEqual(first);
  expect(ai).toHaveBeenCalledTimes(1);
});

it("never gives an answer note its own question, and accepts quotes from the note it answers", async () => {
  const question = await Note.create({
    resumeId,
    category: "project",
    body: "I finished our Campus Inventory Tracker for Database Systems.",
    followUpQuestion: "What did you build yourself?",
    generatedAt: new Date(),
    model: "test",
    promptVersion: "test-v1",
  });
  const body = { category: "project", body: "I built the item search and filtering." };
  const answer = await api.request(`/api/notes/${question.id}/answer`, { method: "POST", body, as: api.johnId });
  const answerId = ((await answer.json()) as { data: { note: { id: string } } }).data.note.id;

  answerWith({
    edits: [edit({ text: "Built the item search and filtering.", quote: "finished our Campus Inventory Tracker" })],
    followUpQuestion: "Did you test it?",
  });
  const { note, suggestions } = await dataOf(await generate(answerId));
  expect(note.followUpQuestion).toBeNull();
  expect(suggestions).toHaveLength(1);
  const saved = (await Suggestion.findOne({ where: { noteId: answerId } }))!;
  expect(saved.evidence).toEqual([{ noteId: question.id, excerpt: "finished our Campus Inventory Tracker" }]);
  expect(String(ai.mock.calls[0]![0].input)).toContain("What did you build yourself?");
});

it("leaves the note ready to try again when OpenAI fails", async () => {
  const noteId = await addNote("I added barcode scanning to the Campus Inventory Tracker last week.");
  ai.mockRejectedValueOnce(new HttpException(502, "The AI couldn't answer right now. Please try again."));
  expect((await generate(noteId)).status).toBe(502);
  expect((await Note.findByPk(noteId))!.generatedAt).toBeNull();

  answerWith({ edits: [edit({})], followUpQuestion: null });
  expect((await generate(noteId)).status).toBe(201);
});

it("saves one result when two requests for the same note arrive together", async () => {
  const noteId = await addNote("I added barcode scanning to the Campus Inventory Tracker last week.");
  answerWith({ edits: [edit({})], followUpQuestion: null });
  // Hold the note so both requests reach the save at the same time.
  const pending = await sequelize.transaction(async (transaction: Transaction) => {
    await Note.findByPk(noteId, { lock: true, transaction });
    const requests = [generate(noteId), generate(noteId)];
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    return requests;
  });
  const responses = await Promise.all(pending);
  expect(responses.map((res) => res.status).sort()).toEqual([200, 201]);
  expect(await Suggestion.count({ where: { noteId } })).toBe(1);
  expect(ai).toHaveBeenCalledTimes(2); // both reached OpenAI, so the save itself had to catch the second
});

it("checks the edits against the resume as it is when saving, in case the student saved during the call", async () => {
  const noteId = await addNote("I added barcode scanning to the Campus Inventory Tracker last week.");
  const bulletId = tracker().bullets[0]!.id;
  const rewrite = edit({ operation: "replace_bullet", bulletId, text: "Built a tracker with barcode scanning." });
  ai.mockImplementation(async () => {
    // The student saves a new bullet while OpenAI is answering.
    const current = (await Resume.findByPk(resumeId))!;
    const document = structuredClone(current.document);
    document.projects[0]!.bullets[0]!.text = "Built an inventory app with React.";
    await current.update({ document, version: current.version + 1 });
    return { answer: { edits: [rewrite, edit({})], followUpQuestion: null }, model: "gpt-test" } as never;
  });
  const { suggestions } = await dataOf(await generate(noteId));
  const saved = (await Resume.findByPk(resumeId))!;
  expect(suggestions.map((suggestion) => suggestion.operation)).toEqual(["replace_bullet", "append_bullet"]);
  expect(suggestions.every((suggestion) => suggestion.baseResumeVersion === saved.version)).toBe(true);
  const replaced = (await Suggestion.findOne({ where: { noteId, operation: "replace_bullet" } }))!;
  expect(replaced.beforeValue).toBe("Built an inventory app with React.");
});

it("returns 404 when the note is deleted during the call", async () => {
  const noteId = await addNote("I added barcode scanning to the Campus Inventory Tracker last week.");
  ai.mockImplementation(async () => {
    await Note.destroy({ where: { id: noteId } });
    return { answer: { edits: [edit({})], followUpQuestion: null }, model: "gpt-test" } as never;
  });
  expect((await generate(noteId)).status).toBe(404);
});

it("drops an overlong follow-up question", async () => {
  const noteId = await addNote("I worked on my project more this week.");
  answerWith({ edits: [], followUpQuestion: `What did you add? ${"Tell me more. ".repeat(30)}` });
  expect((await dataOf(await generate(noteId))).note.followUpQuestion).toBeNull();
});

it("returns 404 for another student's note or an unknown ID, and 400 for a malformed ID", async () => {
  const noteId = await addNote("I added barcode scanning to the Campus Inventory Tracker last week.");
  expect((await generate(noteId, api.janeId)).status).toBe(404);
  expect((await generate(randomUUID())).status).toBe(404);
  expect((await generate("not-a-uuid")).status).toBe(400);
  expect(ai).not.toHaveBeenCalled();
});
