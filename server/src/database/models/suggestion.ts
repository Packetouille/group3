import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, NonAttribute } from "sequelize";
import { sequelize } from "..";
import { Evidence, evidenceSchema, SuggestionChange, suggestionChangeSchema } from "../../schemas/suggestion";
import { assertMatches, jsonValidator } from "../jsonValidator";
import type { NoteModel } from "./note";

export type SuggestionStatus = "pending" | "accepted" | "edited" | "dismissed";

export interface SuggestionModel
  extends Model<InferAttributes<SuggestionModel>, InferCreationAttributes<SuggestionModel>> {
  id: CreationOptional<string>;
  noteId: string;
  title: string;
  operation: SuggestionChange["operation"];
  target: SuggestionChange["target"];
  beforeValue: unknown;
  proposedValue: unknown;
  rationale: string;
  evidence: Evidence;
  status: CreationOptional<SuggestionStatus>;
  approvedValue: unknown;
  baseResumeVersion: number;
  appliedResumeVersion: CreationOptional<number | null>;
  reviewedAt: CreationOptional<Date | null>;
  createdAt: CreationOptional<Date>;
  updatedAt: CreationOptional<Date>;
  Note?: NonAttribute<NoteModel>; // set when the query includes the note
}

export const Suggestion = sequelize.define<SuggestionModel>(
  "Suggestion",
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    noteId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    operation: { type: DataTypes.TEXT, allowNull: false },
    target: { type: DataTypes.JSONB, allowNull: false },
    beforeValue: DataTypes.JSONB,
    proposedValue: {
      type: DataTypes.JSONB,
      allowNull: false,
      validate: {
        // Checked on create; the proposal never changes after that.
        matchesOperation(this: SuggestionModel) {
          const { operation, target, beforeValue, proposedValue } = this;
          assertMatches(suggestionChangeSchema, { operation, target, beforeValue: beforeValue ?? null, proposedValue });
        },
      },
    },
    rationale: { type: DataTypes.TEXT, allowNull: false },
    evidence: { type: DataTypes.JSONB, allowNull: false, validate: jsonValidator(evidenceSchema) },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "pending" },
    approvedValue: DataTypes.JSONB,
    baseResumeVersion: { type: DataTypes.INTEGER, allowNull: false },
    appliedResumeVersion: DataTypes.INTEGER,
    reviewedAt: DataTypes.DATE,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { tableName: "suggestions" }
);
