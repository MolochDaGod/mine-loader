import { defineConfig } from "vitest/config";

// Standalone test config for the API server. Tests run in a Node environment
// and exercise the Express routes via supertest with the AI integration mocked.
export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.{test,spec}.ts"],
  },
});
