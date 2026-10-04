import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { sequelize } from "..";

export type TargetLevel = "internship" | "entry_level" | "both";

export interface StudentProfileModel
  extends Model<InferAttributes<StudentProfileModel>, InferCreationAttributes<StudentProfileModel>> {
  id: string; // the Supabase Auth user ID
  displayName: string;
  targetRole: CreationOptional<string | null>;
  targetLevel: CreationOptional<TargetLevel>;
  openToRemote: CreationOptional<boolean>;
  onboardingCompletedAt: CreationOptional<Date | null>;
  createdAt: CreationOptional<Date>;
  updatedAt: CreationOptional<Date>;
}

export const StudentProfile = sequelize.define<StudentProfileModel>(
  "StudentProfile",
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    displayName: { type: DataTypes.TEXT, allowNull: false },
    targetRole: DataTypes.TEXT,
    targetLevel: { type: DataTypes.TEXT, allowNull: false, defaultValue: "both" },
    openToRemote: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    onboardingCompletedAt: DataTypes.DATE,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { tableName: "student_profiles" }
);
