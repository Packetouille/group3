import { isDeepStrictEqual } from "node:util";
import type { Transaction } from "sequelize";
import { sequelize } from "../database";
import { Note, Resume, Suggestion } from "../database/models";
import type { SuggestionModel } from "../database/models/suggestion";
import { resumeDocumentSchema } from "../schemas/resume";
import type { AcceptSuggestionInput, SuggestionChange } from "../schemas/suggestion";
import { HttpException } from "../utils/httpExceptions";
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
