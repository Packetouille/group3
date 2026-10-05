import * as noteService from "../services/noteService";
import type { Review } from "../services/noteService";
import type { BaseContext, HandlerResult } from "../utils/handler";

export interface GetReviewContext extends BaseContext {
  userId: string;
}

export async function getReviewHandler(ctx: GetReviewContext): Promise<HandlerResult<Review>> {
  return { data: await noteService.getReview(ctx.userId) };
}
