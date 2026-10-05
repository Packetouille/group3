import { ForeignKeyConstraintError, type InferAttributes, UniqueConstraintError } from "sequelize";
import { sequelize } from "../database";
import { Resume, StudentProfile } from "../database/models";
import type { StudentProfileModel } from "../database/models/studentProfile";
import type { SetUpProfileInput, UpdateProfileInput } from "../schemas/profile";
import { emptyResumeDocument } from "../schemas/resume";
import { HttpException } from "../utils/httpExceptions";
import { logger } from "../utils/logger";

export type Profile = InferAttributes<StudentProfileModel>;

const toProfile = (profile: StudentProfileModel): Profile => profile.get({ plain: true });

export async function getProfile(studentId: string): Promise<{ profile: Profile | null }> {
  const profile = await StudentProfile.findByPk(studentId);
  return { profile: profile && toProfile(profile) };
}

/** Creates the profile and an empty resume together. Repeating it returns the existing profile. */
export async function setUpProfile(
  studentId: string,
  { displayName }: SetUpProfileInput
): Promise<{ profile: Profile; created: boolean }> {
  try {
    const profile = await sequelize.transaction(async (transaction) => {
      const newProfile = await StudentProfile.create({ id: studentId, displayName }, { transaction });
      await Resume.create({ studentId, document: emptyResumeDocument() }, { transaction });
      return newProfile;
    });
    return { profile: toProfile(profile), created: true };
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const existing = await StudentProfile.findByPk(studentId);
      if (existing) return { profile: toProfile(existing), created: false };
    }
    if (error instanceof ForeignKeyConstraintError) {
      logger.warn({ studentId }, "Profile setup refused: the Auth user no longer exists");
      throw new HttpException(401, "Sign in to continue");
    }
    throw error;
  }
}

export async function updateProfile(
  studentId: string,
  { onboardingComplete, ...changes }: UpdateProfileInput
): Promise<{ profile: Profile }> {
  const profile = await StudentProfile.findByPk(studentId);
  if (!profile) throw new HttpException(404, "Set up your profile first");
  profile.set(changes);
  if (onboardingComplete) profile.onboardingCompletedAt ??= new Date();
  await profile.save();
  return { profile: toProfile(profile) };
}
