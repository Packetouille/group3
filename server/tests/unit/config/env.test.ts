import { envSchema } from "../../../src/config/env";

const valid = {
  DATABASE_URL: "postgresql://user:pass@db.example.com:5432/postgres",
  SUPABASE_URL: "https://project.supabase.co",
  CORS_ORIGINS: "http://localhost:5173",
};

describe("envSchema", () => {
  it("applies defaults", () => {
    const result = envSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ NODE_ENV: "development", PORT: 4000, OPENAI_MODEL: "gpt-6-luna" });
    expect(result.data?.OPENAI_API_KEY).toBeUndefined();
  });

  it("splits and trims CORS_ORIGINS", () => {
    const result = envSchema.safeParse({ ...valid, CORS_ORIGINS: " https://a.com , https://b.com ," });
    expect(result.data?.CORS_ORIGINS).toEqual(["https://a.com", "https://b.com"]);
  });

  it("keeps only the origin of SUPABASE_URL and requires http(s)", () => {
    const result = envSchema.safeParse({ ...valid, SUPABASE_URL: "https://Project.supabase.co/rest/v1/" });
    expect(result.data?.SUPABASE_URL).toBe("https://project.supabase.co");
    expect(envSchema.safeParse({ ...valid, SUPABASE_URL: "ftp://project.supabase.co" }).success).toBe(false);
  });

  it("rejects a missing DATABASE_URL", () => {
    const result = envSchema.safeParse({ SUPABASE_URL: valid.SUPABASE_URL, CORS_ORIGINS: valid.CORS_ORIGINS });
    expect(result.success).toBe(false);
  });

  it("rejects a CORS_ORIGINS with no origins", () => {
    const result = envSchema.safeParse({ ...valid, CORS_ORIGINS: " , " });
    expect(result.success).toBe(false);
  });
});
