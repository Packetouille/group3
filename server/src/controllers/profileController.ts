import type { SetUpProfileInput, UpdateProfileInput } from "../schemas/profile";
import * as profileService from "../services/profileService";
import type { Profile } from "../services/profileService";
import type { BaseContext, HandlerResult } from "../utils/handler";

export interface GetProfileContext extends BaseContext {
  userId: string;
}

export async function getProfileHandler(ctx: GetProfileContext): Promise<HandlerResult<{ profile: Profile | null }>> {
  return { data: await profileService.getProfile(ctx.userId) };
}

export interface SetUpProfileContext extends BaseContext {
  userId: string;
  input: SetUpProfileInput;
}

export async function setUpProfileHandler(ctx: SetUpProfileContext): Promise<HandlerResult<{ profile: Profile }>> {
  const { profile, created } = await profileService.setUpProfile(ctx.userId, ctx.input);
  return { data: { profile }, statusCode: created ? 201 : 200 };
}

export interface UpdateProfileContext extends BaseContext {
  userId: string;
  input: UpdateProfileInput;
}

export async function updateProfileHandler(ctx: UpdateProfileContext): Promise<HandlerResult<{ profile: Profile }>> {
  return { data: await profileService.updateProfile(ctx.userId, ctx.input) };
}
