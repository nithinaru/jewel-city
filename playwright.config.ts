import { defineConfig, devices } from "@playwright/test";

// desktop + mobile, video + screenshots on every run. real gpu (metal) so timing + fps mean something;
// SWGL=1 falls back to software webgl on machines without one
export default defineConfig({
  testDir: "tests",
  timeout: 120_000,
  workers: 1, // one gpu: parallel runs would halve each other's frame rate
  retries: 0,
  outputDir: "test-results",
  use: {
    baseURL: "http://localhost:3101",
    video: "on",
    screenshot: "on",
    launchOptions: { args: process.env.SWGL ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] },
  },
  webServer: {
    // a production build on its own port: what ships, and fair for fps + download size
    command: "npm run build && npx next start -p 3101",
    url: "http://localhost:3101",
    reuseExistingServer: false,
    timeout: 300_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, channel: "chromium" } }, // full chromium: the headless shell has no pointer lock
    { name: "mobile", use: { ...devices["iPhone 15"], browserName: "chromium" } },
  ],
});
