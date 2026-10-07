import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
});

it("names each missing setting", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
  const { missingEnv } = await import("../../src/lib/env");
  expect(missingEnv).toEqual(["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"]);
});

it("names only the setting that's missing", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
  const { missingEnv } = await import("../../src/lib/env");
  expect(missingEnv).toEqual(["VITE_SUPABASE_PUBLISHABLE_KEY"]);
});

it("counts a URL that isn't a full web address as missing", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "abc.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  const { missingEnv } = await import("../../src/lib/env");
  expect(missingEnv).toEqual(["VITE_SUPABASE_URL"]);
});

it("finds nothing missing when both are set", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  const { env, missingEnv } = await import("../../src/lib/env");
  expect(missingEnv).toEqual([]);
  expect(env.supabaseUrl).toBe("https://example.supabase.co");
});
