import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  workers: 1,
  use: { channel: "msedge", baseURL: "http://127.0.0.1:3417" },
  webServer: {
    command: "npm run start -- --port 3417",
    url: "http://127.0.0.1:3417",
  },
});
