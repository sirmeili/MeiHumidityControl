import { defineConfig, devices } from "@playwright/test";

// The card's browser tests: the built bundle in a blank Chromium page, driven
// the way Home Assistant drives it (setConfig, then hass). `npm test` builds first.
export default defineConfig({
  testDir: "test",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
