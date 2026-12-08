// AI attribution: written with Claude Code (Anthropic).
/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Forward API calls to the FastAPI backend during development.
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  build: {
    rolldownOptions: {
      output: {
        // Large, rarely-changing libraries get their own chunks so app changes
        // don't invalidate them and no single chunk dominates.
        advancedChunks: {
          groups: [
            { name: "katex", test: /node_modules[\\/]katex/ },
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
});
