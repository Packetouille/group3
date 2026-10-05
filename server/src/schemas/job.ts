import { z } from "zod";

export const jobParamsSchema = z.strictObject({ id: z.uuid() });

export type JobParams = z.infer<typeof jobParamsSchema>;
