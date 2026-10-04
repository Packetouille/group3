import { z } from "zod";
import { resumeDocumentSchema } from "./resume";

// Where in the resume a requirement is shown, plus the exact text.
const resumeEvidenceSchema = z
  .strictObject({
    section: resumeDocumentSchema.keyof(),
    itemId: z.uuid().optional(),
    bulletId: z.uuid().optional(),
    field: z.string().max(50).optional(),
    quote: z.string().min(1).max(1000),
  })
  .refine((ref) => (ref.section === "contact" || ref.itemId) && (!ref.bulletId || ref.itemId), {
    message: "Evidence outside contact must name its item",
    path: ["itemId"],
  });

const requirementSchema = z
  .strictObject({
    requirement: z.string().min(1).max(200),
    postingExcerpt: z.string().min(1).max(1000),
    assessment: z.enum(["demonstrated", "missing", "unverified"]),
    explanation: z.string().min(1).max(1000),
    resumeEvidence: z.array(resumeEvidenceSchema).max(5),
  })
  .refine((req) => req.assessment !== "demonstrated" || req.resumeEvidence.length > 0, {
    message: "A demonstrated requirement needs resume evidence",
    path: ["resumeEvidence"],
  });

export const analysisResultSchema = z
  .strictObject({
    fitLabel: z.enum(["strong", "good", "partial", "insufficient_evidence"]),
    summary: z.string().max(1000),
    requirements: z.array(requirementSchema).max(30),
  })
  .refine((result) => result.fitLabel === "insufficient_evidence" || result.requirements.length > 0, {
    message: "A fit label needs at least one requirement",
    path: ["requirements"],
  });

export type AnalysisResult = z.infer<typeof analysisResultSchema>;
