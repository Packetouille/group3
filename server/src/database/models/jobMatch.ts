import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { sequelize } from "..";

export type JobSource = "greenhouse" | "lever" | "ashby" | "demo";
export type Workplace = "remote" | "hybrid" | "onsite" | "unknown";
export type RoleLevel = "internship" | "entry_level" | "other" | "unknown";

export interface JobMatchModel extends Model<InferAttributes<JobMatchModel>, InferCreationAttributes<JobMatchModel>> {
  id: CreationOptional<string>;
  resumeId: string;
  batchId: string;
  position: number;
  source: JobSource;
  title: string;
  company: string;
  location: CreationOptional<string | null>;
  workplace: CreationOptional<Workplace>;
  roleLevel: CreationOptional<RoleLevel>;
  sourceUrl: string;
  descriptionText: string;
  publishedAt: CreationOptional<Date | null>;
  searchedAt: Date;
  createdAt: CreationOptional<Date>;
}

export const JobMatch = sequelize.define<JobMatchModel>(
  "JobMatch",
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    resumeId: { type: DataTypes.UUID, allowNull: false },
    batchId: { type: DataTypes.UUID, allowNull: false },
    position: { type: DataTypes.INTEGER, allowNull: false },
    source: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    company: { type: DataTypes.TEXT, allowNull: false },
    location: DataTypes.TEXT,
    workplace: { type: DataTypes.TEXT, allowNull: false, defaultValue: "unknown" },
    roleLevel: { type: DataTypes.TEXT, allowNull: false, defaultValue: "unknown" },
    sourceUrl: { type: DataTypes.TEXT, allowNull: false },
    descriptionText: { type: DataTypes.TEXT, allowNull: false },
    publishedAt: DataTypes.DATE,
    searchedAt: { type: DataTypes.DATE, allowNull: false },
    createdAt: DataTypes.DATE,
  },
  { tableName: "job_matches", updatedAt: false }
);
