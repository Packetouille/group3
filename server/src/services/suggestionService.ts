import { isDeepStrictEqual } from "node:util";
import type { Transaction } from "sequelize";
import { sequelize } from "../database";
import { Note, Resume, Suggestion } from "../database/models";
import type { NoteModel } from "../database/models/note";
import type { SuggestionModel } from "../database/models/suggestion";
import { resumeDocumentSchema } from "../schemas/resume";
import type { AcceptSuggestionInput, SuggestionChange } from "../schemas/suggestion";
import { HttpException } from "../utils/httpExceptions";
import { logger } from "../utils/logger";
import { askOpenAI } from "./ai/openai";
import { clean } from "./ai/text";
import {
  checkEdits,
  suggestionsAnswerSchema,
  suggestionsInput,
  suggestionsInstructions,
  suggestionsPromptVersion,
} from "./ai/suggestions";
import { type NoteView, oldestFirst, type SuggestionView, toNote, toSuggestion } from "./noteService";
import { applyChange, approvedValue } from "./resumeChanges";
import { findResume, type ResumeView, toResumeView } from "./resumeService";

// Finds and locks one of the student's suggestions, through its note's resume.
async function lockSuggestion(resumeId: string, suggestionId: string, transaction: Transaction) {
  const suggestion = await Suggestion.findOne({
    where: { id: suggestionId },
    include: [{ model: Note, where: { resumeId }, attributes: [] }],
    lock: { level: transaction.LOCK.UPDATE, of: Suggestion },
    transaction,
  });
  if (!suggestion) throw new HttpException(404, "Suggestion not found");
  return suggestion;
}

const changeOf = ({ operation, target, beforeValue, proposedValue }: SuggestionModel) =>
  ({ operation, target, beforeValue, proposedValue }) as SuggestionChange;

/** Applies the suggestion, or the student's edit of it, and records the decision in the same transaction. */
export async function acceptSuggestion(
  studentId: string,
  suggestionId: string,
  { editedText }: AcceptSuggestionInput
): Promise<ResumeView> {
  const { id: resumeId } = await findResume(studentId);
  return sequelize.transaction(async (transaction) => {
    // The resume first and then the suggestion, in the same order every time.
    const resume = (await Resume.findByPk(resumeId, { lock: transaction.LOCK.UPDATE, transaction }))!;
    const suggestion = await lockSuggestion(resumeId, suggestionId, transaction);
    if (suggestion.status === "dismissed") throw new HttpException(409, "You dismissed this suggestion");
    if (suggestion.status !== "pending") return toResumeView(resume);

    const change = changeOf(suggestion);
    const value = approvedValue(change, editedText);
    const document = applyChange(resume.document, { ...change, proposedValue: value } as SuggestionChange);
    if (!resumeDocumentSchema.safeParse(document).success) {
      throw editedText === undefined
        ? new HttpException(409, "This suggestion no longer fits your resume.")
        : new HttpException(400, "Your edit doesn't fit that part of your resume.");
    }

    const now = new Date();
    const version = resume.version + 1;
    await resume.update({ document, version, savedAt: now }, { transaction });
    await suggestion.update(
      {
        status: isDeepStrictEqual(value, change.proposedValue) ? "accepted" : "edited",
        approvedValue: value,
        appliedResumeVersion: version,
        reviewedAt: now,
      },
      { transaction }
    );
    return toResumeView(resume);
  });
}

export async function dismissSuggestion(studentId: string, suggestionId: string) {
  const { id: resumeId } = await findResume(studentId);
  const suggestion = await sequelize.transaction(async (transaction) => {
    const suggestion = await lockSuggestion(resumeId, suggestionId, transaction);
    if (suggestion.status === "dismissed") return suggestion;
    if (suggestion.status !== "pending") throw new HttpException(409, "You already accepted this suggestion");
    return suggestion.update({ status: "dismissed", reviewedAt: new Date() }, { transaction });
  });
  return { suggestion: { id: suggestion.id, status: suggestion.status, reviewedAt: suggestion.reviewedAt } };
}

export type DismissedSuggestion = Awaited<ReturnType<typeof dismissSuggestion>>;

interface Generated {
  note: NoteView;
  suggestions: SuggestionView[];
  created: boolean;
}

const savedResult = async (note: NoteModel, transaction?: Transaction): Promise<Generated> => ({
  note: toNote(note),
  suggestions: (await Suggestion.findAll({ where: { noteId: note.id }, order: oldestFirst, transaction })).map(
    toSuggestion
  ),
  created: false,
});

/**
 * Asks OpenAI for edits and a follow-up question about the note, keeps only the edits that pass every check, and
 * saves them. The call happens outside any transaction; a failed call leaves the note ready to try again.
 */
export async function generateSuggestions(studentId: string, noteId: string): Promise<Generated> {
  const resume = await findResume(studentId);
  const note = await Note.findOne({ where: { id: noteId, resumeId: resume.id } });
  if (!note) throw new HttpException(404, "Note not found");
  if (note.generatedAt) return savedResult(note);

  const earlier = note.parentNoteId ? await Note.findByPk(note.parentNoteId) : null;
  const { answer, model } = await askOpenAI({
    name: "suggestions",
    instructions: suggestionsInstructions,
    input: suggestionsInput(resume.document, note, earlier),
    schema: suggestionsAnswerSchema,
    maxOutputTokens: 4000,
  });
  // Answers never get their own question, so questions can't chain; an overlong question is dropped.
  const asked = answer.followUpQuestion && clean(answer.followUpQuestion);
  const question = note.parentNoteId || !asked || asked.length > 300 ? null : asked;

  return sequelize.transaction(async (transaction) => {
    const locked = await Note.findByPk(note.id, { lock: transaction.LOCK.UPDATE, transaction });
    if (!locked) throw new HttpException(404, "Note not found"); // deleted during the call
    if (locked.generatedAt) return savedResult(locked, transaction); // another request saved first

    // Check against the resume as it is now, in case the student saved it during the call.
    const current = (await Resume.findByPk(resume.id, { transaction }))!;
    const checked = checkEdits(answer.edits, current.document, earlier ? [note, earlier] : [note]);
    logger.info({ noteId: note.id, proposed: answer.edits.length, kept: checked.length }, "Suggestions checked");

    const now = new Date();
    await locked.update(
      { followUpQuestion: question, generatedAt: now, model, promptVersion: suggestionsPromptVersion },
      { transaction }
    );
    const suggestions: SuggestionModel[] = [];
    for (const [index, { change, title, rationale, evidence }] of checked.entries()) {
      const suggestion = await Suggestion.create(
        {
          noteId: note.id,
          title,
          rationale,
          evidence,
          baseResumeVersion: current.version,
          ...change,
          // A millisecond apart, so the review lists them in the AI's order.
          createdAt: new Date(now.getTime() + index),
        },
        { transaction }
      );
      suggestions.push(suggestion);
    }
    return { note: toNote(locked), suggestions: suggestions.map(toSuggestion), created: true };
  });
}
