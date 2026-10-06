import type { JobSearchInput } from "../schemas/resume";
import * as jobService from "../services/jobService";
import type { JobDetail, JobList } from "../services/jobService";
import type { BaseContext, HandlerResult } from "../utils/handler";

export interface ListJobsContext extends BaseContext {
  userId: string;
}

export async function listJobsHandler(ctx: ListJobsContext): Promise<HandlerResult<JobList>> {
  return { data: await jobService.listJobs(ctx.userId) };
}

export interface GetJobContext extends BaseContext {
  userId: string;
  jobId: string;
}

export async function getJobHandler(ctx: GetJobContext): Promise<HandlerResult<JobDetail>> {
  return { data: await jobService.getJob(ctx.userId, ctx.jobId) };
}

export interface CompareJobContext extends BaseContext {
  userId: string;
  jobId: string;
}

export async function compareJobHandler(ctx: CompareJobContext): Promise<HandlerResult<JobDetail>> {
  const { created, ...detail } = await jobService.compareJob(ctx.userId, ctx.jobId);
  return { data: detail, statusCode: created ? 201 : 200 };
}

export interface SearchJobsContext extends BaseContext {
  userId: string;
  input: JobSearchInput;
}

export async function searchJobsHandler(ctx: SearchJobsContext): Promise<HandlerResult<JobList>> {
  return { data: await jobService.searchJobs(ctx.userId, ctx.input), statusCode: 201 };
}
