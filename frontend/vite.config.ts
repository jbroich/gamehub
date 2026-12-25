import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    // Gleiche Origin wie im Betrieb, siehe docs/adr/009.
    proxy: {
      "/api": "http://localhost:8080",
      "/ws": { target: "http://localhost:8080", ws: true },
    },
  },
  test: { environment: "jsdom", setupFiles: "./src/test-setup.ts" },
});
