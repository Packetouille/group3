import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { sequelize } from "..";
import { AnalysisResult, analysisResultSchema } from "../../schemas/analysis";
import { ResumeDocument, resumeDocumentSchema } from "../../schemas/resume";
import { jsonValidator } from "../jsonValidator";

export interface ResumeAnalysisModel
  extends Model<InferAttributes<ResumeAnalysisModel>, InferCreationAttributes<ResumeAnalysisModel>> {
  id: CreationOptional<string>;
  jobMatchId: string;
  resumeVersion: number;
  resumeSavedAt: Date;
  resumeSnapshot: ResumeDocument;
  result: AnalysisResult;
  model: string;
  promptVersion: string;
  createdAt: CreationOptional<Date>;
}

export const ResumeAnalysis = sequelize.define<ResumeAnalysisModel>(
  "ResumeAnalysis",
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    jobMatchId: { type: DataTypes.UUID, allowNull: false },
    resumeVersion: { type: DataTypes.INTEGER, allowNull: false },
    resumeSavedAt: { type: DataTypes.DATE, allowNull: false },
    resumeSnapshot: { type: DataTypes.JSONB, allowNull: false, validate: jsonValidator(resumeDocumentSchema) },
    result: { type: DataTypes.JSONB, allowNull: false, validate: jsonValidator(analysisResultSchema) },
    model: { type: DataTypes.TEXT, allowNull: false },
    promptVersion: { type: DataTypes.TEXT, allowNull: false },
    createdAt: DataTypes.DATE,
  },
  { tableName: "resume_analyses", updatedAt: false }
);
