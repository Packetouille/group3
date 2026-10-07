import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
});

it("names the missing setting and where to add it", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  const { MissingSettings } = await import("../../src/components/layout/MissingSettings");
  render(<MissingSettings />);
  expect(screen.getByRole("heading", { name: "The client's settings are missing" })).toBeInTheDocument();
  expect(screen.getByText(/Add VITE_SUPABASE_URL to/)).toBeInTheDocument();
  expect(screen.queryByText(/VITE_SUPABASE_PUBLISHABLE_KEY/)).not.toBeInTheDocument();
});
