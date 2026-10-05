import { z } from "zod";

export const targetLevels = ["internship", "entry_level", "both"] as const;

export type TargetLevel = (typeof targetLevels)[number];

const displayName = z.string().trim().min(1).max(100);

export const setUpProfileSchema = z.strictObject({ displayName });

export type SetUpProfileInput = z.infer<typeof setUpProfileSchema>;

export const updateProfileSchema = z.strictObject({
  displayName: displayName.optional(),
  targetRole: z.string().trim().min(1).max(100).nullable().optional(),
  targetLevel: z.enum(targetLevels).optional(),
  openToRemote: z.boolean().optional(),
  // Sets onboardingCompletedAt the first time; later requests keep that time.
  onboardingComplete: z.literal(true).optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
