import type { SaveResumeInput } from "../schemas/resume";
import * as resumeService from "../services/resumeService";
import type { ResumeView } from "../services/resumeService";
import type { BaseContext, HandlerResult } from "../utils/handler";

export interface GetResumeContext extends BaseContext {
  userId: string;
}

export async function getResumeHandler(ctx: GetResumeContext): Promise<HandlerResult<ResumeView>> {
  return { data: await resumeService.getResume(ctx.userId) };
}

export interface SaveResumeContext extends BaseContext {
  userId: string;
  input: SaveResumeInput;
}

export async function saveResumeHandler(ctx: SaveResumeContext): Promise<HandlerResult<ResumeView>> {
  return { data: await resumeService.saveResume(ctx.userId, ctx.input) };
}
