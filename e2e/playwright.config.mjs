import { defineConfig } from "@playwright/test";

// Static site only: submitting closed on 2026-11-30 (roadmap P3-4), so no Worker; it reads the final data/official.json and data/results.json.
// The static server uses 8081 so a 8080 preview can stay up.
export default defineConfig({
  testDir: "tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://localhost:8081", viewport: { width: 390, height: 900 } },
  webServer: [
    {
      command: "python3 -m http.server -d ../docs 8081",
      url: "http://localhost:8081/",
      reuseExistingServer: false,
      stdout: "ignore",
      stderr: "ignore",
    },
  ],
});
