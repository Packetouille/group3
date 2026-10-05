import { z } from "zod";

export const noteCategories = ["course", "project", "work", "other"] as const;

export type NoteCategory = (typeof noteCategories)[number];

// A new note, or an answer to a note's follow-up question.
export const noteInputSchema = z.strictObject({
  category: z.enum(noteCategories),
  body: z.string().trim().min(1).max(10_000),
});

export type NoteInput = z.infer<typeof noteInputSchema>;
