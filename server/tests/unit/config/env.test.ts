import { envSchema } from "../../../src/config/env";

const valid = {
  DATABASE_URL: "postgresql://user:pass@db.example.com:5432/postgres",
  CORS_ORIGINS: "http://localhost:5173",
};

describe("envSchema", () => {
  it("applies defaults", () => {
    const result = envSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ NODE_ENV: "development", PORT: 4000 });
  });

  it("splits and trims CORS_ORIGINS", () => {
    const result = envSchema.safeParse({ ...valid, CORS_ORIGINS: " https://a.com , https://b.com ," });
    expect(result.data?.CORS_ORIGINS).toEqual(["https://a.com", "https://b.com"]);
  });

  it("rejects a missing DATABASE_URL", () => {
    const result = envSchema.safeParse({ CORS_ORIGINS: valid.CORS_ORIGINS });
    expect(result.success).toBe(false);
  });

  it("rejects a CORS_ORIGINS with no origins", () => {
    const result = envSchema.safeParse({ ...valid, CORS_ORIGINS: " , " });
    expect(result.success).toBe(false);
  });
});
