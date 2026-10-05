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
