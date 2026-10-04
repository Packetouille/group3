import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { sequelize } from "..";

export type NoteCategory = "course" | "project" | "work" | "other";

export interface NoteModel extends Model<InferAttributes<NoteModel>, InferCreationAttributes<NoteModel>> {
  id: CreationOptional<string>;
  resumeId: string;
  parentNoteId: CreationOptional<string | null>;
  category: NoteCategory;
  body: string;
  followUpQuestion: CreationOptional<string | null>;
  followUpSkippedAt: CreationOptional<Date | null>;
  generatedAt: CreationOptional<Date | null>;
  model: CreationOptional<string | null>;
  promptVersion: CreationOptional<string | null>;
  createdAt: CreationOptional<Date>;
  updatedAt: CreationOptional<Date>;
}

export const Note = sequelize.define<NoteModel>(
  "Note",
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    resumeId: { type: DataTypes.UUID, allowNull: false },
    parentNoteId: DataTypes.UUID,
    category: { type: DataTypes.TEXT, allowNull: false },
    body: { type: DataTypes.TEXT, allowNull: false },
    followUpQuestion: DataTypes.TEXT,
    followUpSkippedAt: DataTypes.DATE,
    generatedAt: DataTypes.DATE,
    model: DataTypes.TEXT,
    promptVersion: DataTypes.TEXT,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { tableName: "notes" }
);
