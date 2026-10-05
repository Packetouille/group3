import type { Order } from "sequelize";
import { JobMatch, ResumeAnalysis } from "../database/models";
import type { JobMatchModel } from "../database/models/jobMatch";
import { HttpException } from "../utils/httpExceptions";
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
  const comparisons = await ResumeAnalysis.findAll({
    where: { jobMatchId: jobs.map((job) => job.id) },
    attributes: ["jobMatchId", "resumeVersion", "result"],
    order: newestFirst,
  });

  return {
    lastJobSearch: { searchedAt: search.searchedAt, filters: search.filters },
    jobs: jobs.map((job) => {
      const latest = comparisons.find((comparison) => comparison.jobMatchId === job.id);
      return {
        ...toJob(job),
        latestComparison: latest
          ? { fitLabel: latest.result.fitLabel, outOfDate: latest.resumeVersion !== resume.version }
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
