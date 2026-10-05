import { z } from "zod";

// Local development reads server/.env; deployed hosts set real environment variables instead.
if (process.env.NODE_ENV !== "test") {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
  DATABASE_URL: z.url(),
  SUPABASE_URL: z.httpUrl().transform((url) => new URL(url).origin),
  CORS_ORIGINS: z
    .string()
    .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean))
    .pipe(z.array(z.url()).min(1)),
  // Optional, so the app runs without it; the AI endpoints then return 503.
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().min(1).default("gpt-6-luna"),
});

export type Env = z.infer<typeof envSchema>;

const result = envSchema.safeParse(process.env);
if (!result.success) {
  throw new Error(`Invalid environment variables (see server/.env.example):\n${z.prettifyError(result.error)}`);
}

export const env: Env = result.data;
