import { Resume } from "../database/models";
import type { ResumeModel } from "../database/models/resume";
import type { ResumeDocument, SaveResumeInput } from "../schemas/resume";
import { HttpException } from "../utils/httpExceptions";

export interface ResumeView {
  document: ResumeDocument;
  version: number;
  savedAt: Date;
}

export const toResumeView = ({ document, version, savedAt }: ResumeModel): ResumeView => ({
  document,
  version,
  savedAt,
});

const notSetUp = () => new HttpException(404, "Set up your profile first");

/** The student's resume; 404 before setup. */
export async function findResume(studentId: string): Promise<ResumeModel> {
  const resume = await Resume.findOne({ where: { studentId } });
  if (!resume) throw notSetUp();
  return resume;
}

export async function getResume(studentId: string): Promise<ResumeView> {
  return toResumeView(await findResume(studentId));
}

/** Saves only if `version` is still current, so a save from an outdated copy can't overwrite a newer one. */
export async function saveResume(studentId: string, { document, version }: SaveResumeInput): Promise<ResumeView> {
  const [count, [saved]] = await Resume.update(
    { document, version: version + 1, savedAt: new Date() },
    { where: { studentId, version }, returning: true }
  );
  if (count === 1) return toResumeView(saved);
  if (await Resume.count({ where: { studentId } })) {
    throw new HttpException(409, "Your resume was saved somewhere else. Reload it to get the latest version.");
  }
  throw notSetUp();
}
