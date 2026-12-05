import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// The API is reached through the dev server proxy, so the browser sees one
// origin and the backend's CORS policy stays closed.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: process.env.VITE_API_TARGET || "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
});
