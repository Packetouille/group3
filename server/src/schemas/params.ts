import { z } from "zod";

// For routes like /api/jobs/:id.
export const idParamsSchema = z.strictObject({ id: z.uuid() });

export type IdParams = z.infer<typeof idParamsSchema>;
