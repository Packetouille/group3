import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Send API calls to the Express server (server/.env PORT) so the browser sees one origin.
    proxy: { "/api": "http://localhost:4000" },
  },
});
