import { randomUUID } from "node:crypto";
import { literal, type Order, type Transaction } from "sequelize";
import { employers } from "../config/employers";
import { sequelize } from "../database";
import { JobMatch, Resume, ResumeAnalysis, StudentProfile } from "../database/models";
import type { JobMatchModel } from "../database/models/jobMatch";
import type { AnalysisResult } from "../schemas/analysis";
import type { JobSearchFilters, JobSearchInput } from "../schemas/resume";
import { HttpException } from "../utils/httpExceptions";
import { logger } from "../utils/logger";
import {
  checkComparison,
  comparisonAnswerSchema,
  comparisonInput,
  comparisonInstructions,
  comparisonPromptVersion,
} from "./ai/comparison";
import { askOpenAI } from "./ai/openai";
import { downloadBoard, withDescription } from "./jobBoards";
import { inSearchArea, pickBest, resultLimit } from "./jobSearch";
import { findResume } from "./resumeService";

const toJob = (job: JobMatchModel) => ({
  id: job.id,
  position: job.position,
  source: job.source,
  title: job.title,
  company: job.company,
  location: job.location,
  workplace: job.workplace,
  roleLevel: job.roleLevel,
  sourceUrl: job.sourceUrl,
  publishedAt: job.publishedAt,
  searchedAt: job.searchedAt,
});

// The ID breaks ties, so the list and the detail always pick the same comparison.
const newestFirst: Order = [
  ["createdAt", "DESC"],
  ["id", "DESC"],
];

/** The jobs from the student's latest search, in order, each with its latest comparison's fit label. */
export async function listJobs(studentId: string) {
  const resume = await findResume(studentId);
  const search = resume.lastJobSearch;
  if (!search) return { lastJobSearch: null, jobs: [] };

  const jobs = await JobMatch.findAll({
    where: { resumeId: resume.id, batchId: search.batchId },
    attributes: { exclude: ["descriptionText"] },
    order: [["position", "ASC"]],
  });
  // Reads only the fit label of each comparison, not the whole result.
  const comparisons = (await ResumeAnalysis.findAll({
    where: { jobMatchId: jobs.map((job) => job.id) },
    attributes: ["jobMatchId", "resumeVersion", [literal("result->>'fitLabel'"), "fitLabel"]],
    order: newestFirst,
    raw: true,
  })) as unknown as { jobMatchId: string; resumeVersion: number; fitLabel: AnalysisResult["fitLabel"] }[];

  return {
    lastJobSearch: { searchedAt: search.searchedAt, filters: search.filters },
    jobs: jobs.map((job) => {
      const latest = comparisons.find((comparison) => comparison.jobMatchId === job.id);
      return {
        ...toJob(job),
        latestComparison: latest
          ? { fitLabel: latest.fitLabel, outOfDate: latest.resumeVersion !== resume.version }
          : null,
      };
    }),
  };
}

/** One of the student's jobs with its latest full comparison and the resume it compared. */
export async function getJob(studentId: string, jobId: string) {
  const resume = await findResume(studentId);
  const job = await JobMatch.findOne({ where: { id: jobId, resumeId: resume.id } });
  if (!job) throw new HttpException(404, "Job not found");

  const latest = await ResumeAnalysis.findOne({ where: { jobMatchId: job.id }, order: newestFirst });
  return {
    job: { ...toJob(job), descriptionText: job.descriptionText },
    comparison: latest && {
      id: latest.id,
      result: latest.result,
      resumeVersion: latest.resumeVersion,
      resumeSavedAt: latest.resumeSavedAt,
      resumeSnapshot: latest.resumeSnapshot,
      createdAt: latest.createdAt,
      outOfDate: latest.resumeVersion !== resume.version,
    },
  };
}

export type JobList = Awaited<ReturnType<typeof listJobs>>;
export type JobDetail = Awaited<ReturnType<typeof getJob>>;

/**
 * Compares the current resume with the job through OpenAI, keeps only what checks out against the posting and
 * the resume, and saves it. If the latest comparison already uses the current resume, it's returned instead.
 */
export async function compareJob(studentId: string, jobId: string): Promise<JobDetail & { created: boolean }> {
  const resume = await findResume(studentId);
  const job = await JobMatch.findOne({ where: { id: jobId, resumeId: resume.id } });
  if (!job) throw new HttpException(404, "Job not found");
  // The version of the latest comparison, without loading its resume copy and result.
  const latestVersion = async (transaction?: Transaction) =>
    (await ResumeAnalysis.findOne({
      where: { jobMatchId: job.id },
      order: newestFirst,
      attributes: ["resumeVersion"],
      transaction,
    }))?.resumeVersion ?? 0;
  if ((await latestVersion()) === resume.version) return { ...(await getJob(studentId, jobId)), created: false };

  const { answer, model } = await askOpenAI({
    name: "comparison",
    instructions: comparisonInstructions,
    input: comparisonInput(resume.document, job),
    schema: comparisonAnswerSchema,
    maxOutputTokens: 6000,
  });
  const result = checkComparison(answer, resume.document, job.descriptionText);
  const kept = result?.requirements.length ?? 0;
  logger.info({ jobId: job.id, proposed: answer.requirements.length, kept }, "Comparison checked");
  if (!result) {
    throw new HttpException(502, "The AI's comparison didn't check out against the posting. Please try again.");
  }

  const created = await sequelize.transaction(async (transaction) => {
    // Locks the job, so two comparisons of the same resume version aren't both saved.
    if (!(await JobMatch.findByPk(job.id, { lock: transaction.LOCK.UPDATE, transaction }))) {
      throw new HttpException(404, "Job not found");
    }
    // Another request saved first, maybe for a newer resume; versions only go up.
    if ((await latestVersion(transaction)) >= resume.version) return false;
    await ResumeAnalysis.create(
      {
        jobMatchId: job.id,
        resumeVersion: resume.version,
        resumeSavedAt: resume.savedAt,
        resumeSnapshot: resume.document,
        result,
        model,
        promptVersion: comparisonPromptVersion,
      },
      { transaction }
    );
    return true;
  });
  return { ...(await getJob(studentId, jobId)), created };
}

/**
 * Downloads the employer list's job boards, keeps the jobs in the student's area, and saves the best few as the
 * student's latest search. Boards that fail are skipped; if every board fails, the previous search stays.
 */
export async function searchJobs(studentId: string, input: JobSearchInput): Promise<JobList> {
  const resume = await findResume(studentId);
  const profile = (await StudentProfile.findByPk(studentId))!;
  const filters: JobSearchFilters = {
    roleLevel: profile.targetLevel,
    location: "US",
    openToRemote: profile.openToRemote,
    ...input,
  };

  const started = Date.now();
  const boards = await Promise.allSettled(employers.map(downloadBoard));
  const failed = employers.flatMap(({ board }, index) => {
    const result = boards[index]!;
    if (result.status === "fulfilled") return [];
    // A network failure's detail (ENOTFOUND, ECONNRESET) is in its cause.
    const cause = result.reason instanceof Error && result.reason.cause ? String(result.reason.cause) : undefined;
    return [{ board, error: String(result.reason), cause }];
  });
  if (failed.length === employers.length) {
    logger.error({ studentId, failed }, "Every job board failed");
    throw new HttpException(502, "The job boards couldn't be reached. Please try again.");
  }
  const postings = boards.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  const inArea = postings.filter((posting) => inSearchArea(posting, filters));
  // Spare candidates replace any whose posting text fails to download or is empty.
  const candidates = pickBest(inArea, filters.roleLevel, profile.targetRole, resultLimit * 2);
  const described = await Promise.allSettled(candidates.map(withDescription));
  const withText = candidates.flatMap((posting, index) => {
    const result = described[index]!;
    return result.status === "fulfilled" && result.value.descriptionText ? [{ ...posting, job: result.value }] : [];
  });
  const jobs = pickBest(withText, filters.roleLevel, profile.targetRole).map(({ job }) => job);
  logger.info(
    {
      studentId,
      failed,
      postings: postings.length,
      inArea: inArea.length,
      saved: jobs.length,
      durationMs: Date.now() - started,
    },
    "Job search"
  );

  const batchId = randomUUID();
  const searchedAt = new Date();
  await sequelize.transaction(async (transaction) => {
    await JobMatch.bulkCreate(
      jobs.map((job, index) => ({ ...job, resumeId: resume.id, batchId, position: index + 1, searchedAt })),
      { transaction }
    );
    const lastJobSearch = {
      batchId,
      searchedAt: searchedAt.toISOString(),
      resumeVersion: resume.version,
      filters,
      resultCount: jobs.length,
    };
    await Resume.update({ lastJobSearch }, { where: { id: resume.id }, transaction });
  });
  return listJobs(studentId);
}
