import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["android/test/*.test.js"] }
});
