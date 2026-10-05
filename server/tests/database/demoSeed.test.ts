import { QueryTypes, UniqueConstraintError } from "sequelize";
import { sequelize } from "../../src/database";
import { seedDemo } from "../../src/database/demoSeed";
import { JobMatch, Note, Resume, ResumeAnalysis, StudentProfile, Suggestion } from "../../src/database/models";
import { JobMatchModel } from "../../src/database/models/jobMatch";
import { NoteModel } from "../../src/database/models/note";
import { ResumeAnalysisModel } from "../../src/database/models/resumeAnalysis";
import { SuggestionModel } from "../../src/database/models/suggestion";

let studentIds: string[];
const removeDemo = () => StudentProfile.destroy({ where: { id: studentIds } });

beforeAll(async () => {
  const users = await sequelize.query<{ id: string }>("SELECT id FROM auth.users WHERE email IN (:emails)", {
    replacements: { emails: ["john.doe@example.com", "jane.doe@example.com"] },
    type: QueryTypes.SELECT,
  });
  studentIds = users.map((user) => user.id);
  await removeDemo();
  await seedDemo();
});

afterAll(async () => {
  await removeDemo();
  await sequelize.close();
});

const johnResume = () =>
  Resume.findOne({ include: { model: StudentProfile, where: { displayName: "John Doe" } }, rejectOnEmpty: true });

it("shows John's workspace as designed", async () => {
  const resume = await johnResume();
  const profile = resume.get("StudentProfile") as InstanceType<typeof StudentProfile>;
  expect(profile).toMatchObject({ targetRole: "Software engineering", targetLevel: "internship", openToRemote: true });
  expect(resume.version).toBe(2);

  const notes = (await Note.findAll({
    where: { resumeId: resume.id },
    include: [Suggestion, { model: Note, as: "answer" }],
  })) as (NoteModel & { Suggestions: SuggestionModel[]; answer: NoteModel | null })[];
  const pending = notes.flatMap((note) => note.Suggestions).filter((suggestion) => suggestion.status === "pending");
  const openQuestions = notes.filter((note) => note.followUpQuestion && !note.answer && !note.followUpSkippedAt);
  expect(pending.length + openQuestions.length).toBe(2);
  expect(notes.flatMap((note) => note.Suggestions.map((suggestion) => suggestion.status)).sort()).toEqual([
    "accepted",
    "dismissed",
    "pending",
  ]);
  const tracker = resume.document.projects[0]!;
  expect(pending[0]?.beforeValue).toBe(tracker.bullets[0]?.text);

  const jobs = (await JobMatch.findAll({
    where: { resumeId: resume.id, batchId: resume.lastJobSearch!.batchId },
    include: ResumeAnalysis,
    order: [["position", "ASC"]],
  })) as (JobMatchModel & { ResumeAnalyses: ResumeAnalysisModel[] })[];
  expect(jobs.map((job) => [job.company, job.ResumeAnalyses[0]?.result.fitLabel])).toEqual([
    ["Acme Health", "good"],
    ["Northwind", "partial"],
    ["Brightline", "good"],
  ]);
  for (const analysis of jobs.flatMap((job) => job.ResumeAnalyses)) {
    expect(analysis).toMatchObject({
      resumeVersion: resume.version,
      resumeSavedAt: resume.savedAt,
      resumeSnapshot: resume.document,
    });
  }
});

it("only quotes text that exists in the notes, postings, and resume", async () => {
  const resume = await johnResume();
  const notes = await Note.findAll({ where: { resumeId: resume.id }, include: Suggestion });
  const bodies = new Map(notes.map((note) => [note.id, note.body]));
  for (const suggestion of notes.flatMap((note) => note.get("Suggestions") as SuggestionModel[])) {
    for (const { noteId, excerpt } of suggestion.evidence) expect(bodies.get(noteId)).toContain(excerpt);
  }

  const jobs = await JobMatch.findAll({ where: { resumeId: resume.id }, include: ResumeAnalysis });
  for (const job of jobs) {
    for (const analysis of job.get("ResumeAnalyses") as ResumeAnalysisModel[]) {
      for (const req of analysis.result.requirements) {
        expect(job.descriptionText).toContain(req.postingExcerpt);
        for (const evidence of req.resumeEvidence) {
          const items = analysis.resumeSnapshot[evidence.section];
          const item = (Array.isArray(items) ? items.find((entry) => entry.id === evidence.itemId) : items) as
            | Record<string, unknown>
            | undefined;
          const bullets = item?.bullets as { id: string; text: string }[] | undefined;
          const quoted = evidence.bulletId
            ? bullets?.find((bullet) => bullet.id === evidence.bulletId)?.text
            : item?.[evidence.field ?? ""];
          expect(JSON.stringify(quoted)).toContain(evidence.quote);
        }
      }
    }
  }
});

it("seeds Jane with her own resume", async () => {
  const jane = await StudentProfile.findOne({ where: { displayName: "Jane Doe" }, include: Resume });
  expect(jane?.get("Resume")).toMatchObject({ version: 1 });
});

it("rolls back everything when a later step fails", async () => {
  // Jane still exists, so seeding fails after all of John's rows are written.
  await StudentProfile.destroy({ where: { displayName: "John Doe" } });
  await expect(seedDemo()).rejects.toBeInstanceOf(UniqueConstraintError);
  expect(await StudentProfile.count({ where: { displayName: "John Doe" } })).toBe(0);
});
