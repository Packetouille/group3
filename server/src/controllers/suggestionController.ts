import type { AcceptSuggestionInput } from "../schemas/suggestion";
import type { ResumeView } from "../services/resumeService";
import * as suggestionService from "../services/suggestionService";
import type { DismissedSuggestion } from "../services/suggestionService";
import type { BaseContext, HandlerResult } from "../utils/handler";

export interface AcceptSuggestionContext extends BaseContext {
  userId: string;
  suggestionId: string;
  input: AcceptSuggestionInput;
}

export async function acceptSuggestionHandler(ctx: AcceptSuggestionContext): Promise<HandlerResult<ResumeView>> {
  return { data: await suggestionService.acceptSuggestion(ctx.userId, ctx.suggestionId, ctx.input) };
}

export interface DismissSuggestionContext extends BaseContext {
  userId: string;
  suggestionId: string;
}

export async function dismissSuggestionHandler(
  ctx: DismissSuggestionContext
): Promise<HandlerResult<DismissedSuggestion>> {
  return { data: await suggestionService.dismissSuggestion(ctx.userId, ctx.suggestionId) };
}
