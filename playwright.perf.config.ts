import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config.ts';

// `npm run perf`: the measurements in e2e/perf, one at a time so they don't compete for the GPU.
// Chromium runs on the GPU (Metal through ANGLE on a Mac), as a visitor's browser would.
export default defineConfig({
  ...base,
  testDir: 'e2e/perf',
  testIgnore: [],
  fullyParallel: false,
  workers: 1,
  expect: { timeout: 30_000 },
  reporter: 'list',
  timeout: 120_000,
  // A laptop's Retina screen: the scene draws at twice the CSS resolution.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], deviceScaleFactor: 2 } }],
  use: {
    ...base.use,
    launchOptions: {
      args:
        process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-gpu'],
    },
  },
});
