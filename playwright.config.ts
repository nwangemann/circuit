import { defineConfig, devices } from '@playwright/test';

// Smoke tests run against the production build, served by `vite preview`. The browser draws
// WebGL on a software renderer, so the site picks its low quality tier: these tests run the low tier.
export default defineConfig({
  testDir: 'e2e',
  // The measurements in e2e/perf (`npm run perf`) and the base-path tests in e2e/pages
  // (`npm run test:pages`) run on their own.
  testIgnore: ['**/perf/**', '**/pages/**'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Each page draws the scene on the CPU. More than a few at once and the driving tests, which
  // steer by feedback, starve.
  // GitHub's runner has four cores for the pages and the server together: two workers there.
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? 'github' : 'list',
  // The scene is drawn by a software renderer here, and the tests run in parallel: the first
  // frame can take several seconds, so assertions wait longer than the 5 s default.
  // A test gets a minute (three for those marked slow): this machine is often busy with other
  // work, and a page that draws on the CPU slows down with it.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: 'http://localhost:4179' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4179 --strictPort',
    url: 'http://localhost:4179',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
