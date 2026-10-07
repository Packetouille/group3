import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Send API calls to the Express server (server/.env PORT) so the browser sees one origin.
    proxy: { "/api": "http://localhost:4000" },
  },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.{ts,tsx}"],
    setupFiles: ["./tests/setup.ts"],
    // Every test starts clean, even when an earlier one failed partway.
    unstubGlobals: true,
    unstubEnvs: true,
    restoreMocks: true,
    mockReset: true,
  },
});
