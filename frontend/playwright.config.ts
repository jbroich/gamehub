import { defineConfig, devices } from "@playwright/test";

/** The whole flow against the local environment, see README.md. */
export default defineConfig({
  testDir: "./e2e",
  // The first start of a game includes the download of its image.
  timeout: 240_000,
  expect: { timeout: 15_000 },
  // A second attempt would hide what goes wrong only sometimes.
  retries: 0,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:5173",
    locale: "de-DE",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      // On Windows, start the hub yourself before the test.
      command: "./mvnw spring-boot:run",
      cwd: "../backend",
      url: "http://localhost:8080/actuator/health/readiness",
      timeout: 180_000,
      reuseExistingServer: true,
    },
    {
      command: "npm run dev",
      url: "http://localhost:5173",
      reuseExistingServer: true,
      // Reports every page that closes its live connection.
      stderr: "ignore",
    },
  ],
});
