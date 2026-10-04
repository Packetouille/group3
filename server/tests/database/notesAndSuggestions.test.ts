import { randomUUID } from "node:crypto";
import { UniqueConstraintError } from "sequelize";
import { sequelize } from "../../src/database";
import { Note, Resume, StudentProfile, Suggestion } from "../../src/database/models";
import { NoteModel } from "../../src/database/models/note";
import { SuggestionModel } from "../../src/database/models/suggestion";
import { createStudent, findJohnId } from "./fixtures";

let johnId: string;
let resumeId: string;

const generated = { generatedAt: new Date(), model: "test-model", promptVersion: "v1" };

const noteBody = "I built the Campus Inventory Tracker using React and SQL.";
const createNote = (fields: Partial<NoteModel> = {}) =>
  Note.create({ resumeId, category: "project", body: noteBody, ...fields });

const suggestionFor = (noteId: string, fields: Partial<SuggestionModel> = {}) => ({
  noteId,
  title: "Clarify your contribution",
  operation: "replace_bullet" as const,
  target: { section: "projects" as const, itemId: randomUUID(), bulletId: randomUUID() },
  beforeValue: "Built an inventory web app for a class project.",
  proposedValue: "Built a campus inventory tracker using React and SQL.",
  rationale: "Names the tools you used.",
  evidence: [{ noteId, excerpt: "using React and SQL" }],
  baseResumeVersion: 1,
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

it("stores a note, its answer, and suggestions in every review state", async () => {
  const note = await createNote({ ...generated, followUpQuestion: "Which parts did you build?" });
  await createNote({ parentNoteId: note.id, body: "I built the search and filtering." });
  const reviewed = { reviewedAt: new Date() };
  const approved = { ...reviewed, approvedValue: "Built a campus inventory tracker.", appliedResumeVersion: 2 };
  await Suggestion.bulkCreate([
    suggestionFor(note.id),
    suggestionFor(note.id, { status: "accepted", ...approved }),
    suggestionFor(note.id, { status: "edited", ...approved }),
    suggestionFor(note.id, { status: "dismissed", ...reviewed }),
  ]);

  const saved = await Note.findByPk(note.id, { include: [Suggestion, { model: Note, as: "answer" }] });
  const statuses = (saved?.get("Suggestions") as SuggestionModel[]).map((suggestion) => suggestion.status);
  expect(saved?.get("answer")).toMatchObject({ body: "I built the search and filtering." });
  expect(statuses.sort()).toEqual(["accepted", "dismissed", "edited", "pending"]);
});

it("rejects review fields that don't match the status", async () => {
  const note = await createNote();
  const mismatches: Partial<SuggestionModel>[] = [
    { status: "pending", reviewedAt: new Date() },
    { status: "accepted", reviewedAt: new Date() },
    { status: "dismissed" },
    { status: "dismissed", reviewedAt: new Date(), approvedValue: "x", appliedResumeVersion: 2 },
  ];
  for (const review of mismatches) {
    await expect(Suggestion.create(suggestionFor(note.id, review))).rejects.toThrow(/suggestions_review_fields_check/);
  }
});

it("rejects an unknown category or status", async () => {
  await expect(createNote({ category: "hobby" as never })).rejects.toThrow(/notes_category_check/);
  const note = await createNote();
  const reviewed = { reviewedAt: new Date(), approvedValue: "x", appliedResumeVersion: 2 };
  const suggestion = suggestionFor(note.id, { ...reviewed, status: "maybe" as never });
  await expect(Suggestion.create(suggestion)).rejects.toThrow(/suggestions_status_check/);
});

it("allows only one answer per follow-up question", async () => {
  const note = await createNote({ ...generated, followUpQuestion: "Which parts did you build?" });
  await createNote({ parentNoteId: note.id });
  await expect(createNote({ parentNoteId: note.id })).rejects.toBeInstanceOf(UniqueConstraintError);
});

it("rejects inconsistent follow-up and generation fields", async () => {
  await expect(createNote({ followUpSkippedAt: new Date() })).rejects.toThrow(/notes_follow_up_skipped_at_check/);
  await expect(createNote({ generatedAt: new Date() })).rejects.toThrow(/notes_generation_fields_check/);
});

it("rejects a proposal or evidence that doesn't fit, including on bulkCreate", async () => {
  const note = await createNote();
  const badProposal = suggestionFor(note.id, { proposedValue: { text: "not a string" } });
  await expect(Suggestion.create(badProposal)).rejects.toMatchObject({
    errors: [expect.objectContaining({ path: "proposedValue" })],
  });
  await expect(Suggestion.bulkCreate([badProposal])).rejects.toMatchObject({
    errors: [expect.objectContaining({ message: expect.stringMatching(/proposedValue/) })],
  });
  await expect(Suggestion.create(suggestionFor(note.id, { evidence: [] }))).rejects.toMatchObject({
    errors: [expect.objectContaining({ path: "evidence" })],
  });
});

it("deletes notes and suggestions with the resume", async () => {
  const note = await createNote();
  await Suggestion.create(suggestionFor(note.id));
  await Resume.destroy({ where: { id: resumeId } });
  expect(await Note.count({ where: { resumeId } })).toBe(0);
  expect(await Suggestion.count({ where: { noteId: note.id } })).toBe(0);
});
