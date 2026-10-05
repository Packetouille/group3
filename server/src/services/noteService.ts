import { Op, type Order, type Transaction } from "sequelize";
import { sequelize } from "../database";
import { Note, Suggestion } from "../database/models";
import type { NoteModel } from "../database/models/note";
import type { SuggestionModel } from "../database/models/suggestion";
import type { NoteInput } from "../schemas/note";
import { HttpException } from "../utils/httpExceptions";
import { findResume } from "./resumeService";

export const toNote = (note: NoteModel) => ({
  id: note.id,
  parentNoteId: note.parentNoteId,
  category: note.category,
  body: note.body,
  followUpQuestion: note.followUpQuestion,
  followUpSkippedAt: note.followUpSkippedAt,
  generatedAt: note.generatedAt,
  createdAt: note.createdAt,
});

export const toSuggestion = (suggestion: SuggestionModel) => ({
  id: suggestion.id,
  status: suggestion.status,
  title: suggestion.title,
  operation: suggestion.operation,
  target: suggestion.target,
  beforeValue: suggestion.beforeValue,
  proposedValue: suggestion.proposedValue,
  rationale: suggestion.rationale,
  evidence: suggestion.evidence,
  baseResumeVersion: suggestion.baseResumeVersion,
  createdAt: suggestion.createdAt,
});

export type NoteView = ReturnType<typeof toNote>;
export type SuggestionView = ReturnType<typeof toSuggestion>;

export const oldestFirst: Order = [
  ["createdAt", "ASC"],
  ["id", "ASC"],
];

export async function createNote(studentId: string, input: NoteInput): Promise<{ note: NoteView }> {
  const resume = await findResume(studentId);
  return { note: toNote(await Note.create({ resumeId: resume.id, ...input })) };
}

// Locks the note, so an answer and a skip of the same question can't both succeed (with Postgres's default READ COMMITTED).
async function lockOpenQuestion(resumeId: string, noteId: string, transaction: Transaction) {
  const note = await Note.findOne({ where: { id: noteId, resumeId }, lock: transaction.LOCK.UPDATE, transaction });
  if (!note) throw new HttpException(404, "Note not found");
  if (!note.followUpQuestion) throw new HttpException(409, "This note has no follow-up question");
  if (note.followUpSkippedAt) throw new HttpException(409, "This question was skipped");
  if (await Note.count({ where: { parentNoteId: note.id }, transaction })) {
    throw new HttpException(409, "This question is already answered");
  }
  return note;
}

/** Saves the answer as a new note linked to the question. Answers never get their own question. */
export async function answerQuestion(studentId: string, noteId: string, input: NoteInput): Promise<{ note: NoteView }> {
  const resume = await findResume(studentId);
  const answer = await sequelize.transaction(async (transaction) => {
    const question = await lockOpenQuestion(resume.id, noteId, transaction);
    return Note.create({ resumeId: resume.id, parentNoteId: question.id, ...input }, { transaction });
  });
  return { note: toNote(answer) };
}

export async function skipQuestion(studentId: string, noteId: string): Promise<{ note: NoteView }> {
  const resume = await findResume(studentId);
  const skipped = await sequelize.transaction(async (transaction) => {
    const question = await lockOpenQuestion(resume.id, noteId, transaction);
    return question.update({ followUpSkippedAt: new Date() }, { transaction });
  });
  return { note: toNote(skipped) };
}

/** Pending suggestions with their source notes, open questions, and notes still waiting for suggestions. */
export async function getReview(studentId: string) {
  const resume = await findResume(studentId);
  const [suggestions, notes] = await Promise.all([
    Suggestion.findAll({
      where: { status: "pending" },
      include: [{ model: Note, where: { resumeId: resume.id } }],
      order: oldestFirst,
    }),
    // Notes without suggestions yet, and notes whose question hasn't been skipped or answered.
    Note.findAll({
      where: {
        resumeId: resume.id,
        "$answer.id$": null,
        [Op.or]: [{ generatedAt: null }, { followUpQuestion: { [Op.ne]: null }, followUpSkippedAt: null }],
      },
      include: [{ model: Note, as: "answer", attributes: [] }],
      order: oldestFirst,
    }),
  ]);
  const questions = notes.filter((note) => note.followUpQuestion);
  return {
    count: suggestions.length + questions.length,
    suggestions: suggestions.map((suggestion) => ({ ...toSuggestion(suggestion), note: toNote(suggestion.Note!) })),
    questions: questions.map(toNote),
    waitingNotes: notes.filter((note) => !note.generatedAt).map(toNote),
  };
}

export type Review = Awaited<ReturnType<typeof getReview>>;
