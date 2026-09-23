import { defineConfig } from "vitest/config";
// Note: import.meta.dirname requires Node.js 21+ (available in this project's Node v22)
export default defineConfig({
  test: {
    environment: "node",
    globals: false,
  },
  resolve: {
    alias: {
      "@": import.meta.dirname,
    },
  },
});
