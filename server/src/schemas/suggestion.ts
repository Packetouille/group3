import { z } from "zod";
import { bulletSchema, resumeDocumentSchema } from "./resume";

const id = z.uuid();
const { contact, ...lists } = resumeDocumentSchema.shape;
const listSection = z.enum(["education", "coursework", "skills", "projects", "experience"]);
const bulletSection = z.enum(["projects", "experience"]);
const bulletText = bulletSchema.shape.text;

// Schema for a field set_field may change; undefined for IDs, lists with IDs, and unknown names.
const fieldSchema = (section: "contact" | z.infer<typeof listSection>, field: string) => {
  const shape: Record<string, z.ZodType> = section === "contact" ? contact.shape : lists[section].element.shape;
  if (["id", "links", "bullets"].includes(field) || !Object.hasOwn(shape, field)) return undefined;
  return shape[field];
};

// What a suggestion changes. The operation decides the target's shape and the value types.
export const suggestionChangeSchema = z
  .discriminatedUnion("operation", [
    z.strictObject({
      operation: z.literal("set_field"),
      target: z.union([
        z.strictObject({ section: z.literal("contact"), field: z.string() }),
        z.strictObject({ section: listSection, itemId: id, field: z.string() }),
      ]),
      beforeValue: z.unknown(),
      proposedValue: z.unknown(),
    }),
    z.strictObject({
      operation: z.literal("add_item"),
      target: z.strictObject({ section: listSection }),
      beforeValue: z.null(),
      proposedValue: z.unknown(),
    }),
    z.strictObject({
      operation: z.literal("append_bullet"),
      target: z.strictObject({ section: bulletSection, itemId: id }),
      beforeValue: z.null(),
      proposedValue: bulletSchema,
    }),
    z.strictObject({
      operation: z.literal("replace_bullet"),
      target: z.strictObject({ section: bulletSection, itemId: id, bulletId: id }),
      beforeValue: bulletText,
      proposedValue: bulletText,
    }),
  ])
  .superRefine((change, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (change.operation === "set_field") {
      const field = fieldSchema(change.target.section, change.target.field);
      if (!field) return fail("target", `${change.target.field} can't be changed`);
      if (change.proposedValue === null) return fail("proposedValue", "Can't clear a field");
      if (!field.safeParse(change.beforeValue).success) fail("beforeValue", "Doesn't fit the field");
      if (!field.safeParse(change.proposedValue).success) fail("proposedValue", "Doesn't fit the field");
    }
    if (change.operation === "add_item") {
      const item = lists[change.target.section].element;
      if (!item.safeParse(change.proposedValue).success) fail("proposedValue", "Doesn't fit the section");
    }
  });

export type SuggestionChange = z.infer<typeof suggestionChangeSchema>;

export const evidenceSchema = z
  .array(z.strictObject({ noteId: id, excerpt: z.string().min(1).max(1000) }))
  .min(1)
  .max(5);

export type Evidence = z.infer<typeof evidenceSchema>;

// Accepting a suggestion, optionally with the student's own text in place of the proposed text.
export const acceptSuggestionSchema = z
  .strictObject({ editedText: z.string().trim().min(1).max(1000).optional() })
  .default({});

export type AcceptSuggestionInput = z.infer<typeof acceptSuggestionSchema>;
