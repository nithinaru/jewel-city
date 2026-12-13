import { defineConfig, devices } from "@playwright/test";

// desktop + mobile, video + screenshots on every run, software webgl so 3d works headless
export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  retries: 0,
  outputDir: "test-results",
  use: {
    baseURL: "http://localhost:3100",
    video: "on",
    screenshot: "on",
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3100",
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["iPhone 15"], browserName: "chromium" } },
  ],
});
