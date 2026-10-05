import { z } from "zod";

const displayName = z.string().trim().min(1).max(100);

export const setUpProfileSchema = z.strictObject({ displayName });

export type SetUpProfileInput = z.infer<typeof setUpProfileSchema>;

export const updateProfileSchema = z.strictObject({
  displayName: displayName.optional(),
  targetRole: z.string().trim().min(1).max(100).nullable().optional(),
  targetLevel: z.enum(["internship", "entry_level", "both"]).optional(),
  openToRemote: z.boolean().optional(),
  // Sets onboardingCompletedAt the first time; later requests keep that time.
  onboardingComplete: z.literal(true).optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
