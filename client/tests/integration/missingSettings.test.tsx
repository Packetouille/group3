import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  // Puts back setup.ts's fake Supabase client after the test that uses the real one.
  vi.doMock("../../src/lib/supabase", () => import("../supabase"));
  // main.tsx renders into its own root, which cleanup() doesn't remove.
  document.body.innerHTML = "";
});

it("names the missing setting and where to add it", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  const { MissingSettings } = await import("../../src/components/layout/MissingSettings");
  render(<MissingSettings />);
  expect(screen.getByRole("heading", { name: "The client's settings are missing" })).toBeInTheDocument();
  expect(screen.getByText(/Add or fix VITE_SUPABASE_URL in/)).toBeInTheDocument();
  expect(screen.queryByText(/VITE_SUPABASE_PUBLISHABLE_KEY/)).not.toBeInTheDocument();
});

it("starts on that page instead of crashing, without creating the Supabase client", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "abc.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  // The real client, which can't be created with that URL.
  vi.doUnmock("../../src/lib/supabase");
  document.body.innerHTML = '<div id="root"></div>';
  await import("../../src/main");
  expect(await screen.findByRole("heading", { name: "The client's settings are missing" })).toBeInTheDocument();
});
