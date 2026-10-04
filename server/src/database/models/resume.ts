import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { sequelize } from "..";
import { LastJobSearch, lastJobSearchSchema, ResumeDocument, resumeDocumentSchema } from "../../schemas/resume";
import { jsonValidator } from "../jsonValidator";

export interface ResumeModel extends Model<InferAttributes<ResumeModel>, InferCreationAttributes<ResumeModel>> {
  id: CreationOptional<string>;
  studentId: string;
  document: ResumeDocument;
  version: CreationOptional<number>;
  savedAt: CreationOptional<Date>;
  lastJobSearch: CreationOptional<LastJobSearch | null>;
  createdAt: CreationOptional<Date>;
  updatedAt: CreationOptional<Date>;
}

export const Resume = sequelize.define<ResumeModel>(
  "Resume",
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    studentId: { type: DataTypes.UUID, allowNull: false },
    document: { type: DataTypes.JSONB, allowNull: false, validate: jsonValidator(resumeDocumentSchema) },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    savedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    lastJobSearch: { type: DataTypes.JSONB, validate: jsonValidator(lastJobSearchSchema) },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { tableName: "resumes" }
);
