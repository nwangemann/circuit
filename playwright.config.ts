import { defineConfig, devices } from '@playwright/test';

// The browser tests run against the production build, served by `vite preview`. On a Mac the
// browser draws on the GPU, as a visitor's does, and the site picks its high quality tier (medium
// for a phone). In CI, off a Mac, or with `CPU=1`, it draws on a software renderer, several times
// slower, and the site picks its low tier.
const gpu = process.platform === 'darwin' && !process.env.CI && !process.env.CPU;

export default defineConfig({
  testDir: 'e2e',
  // The measurements in e2e/perf (`npm run perf`) and the base-path tests in e2e/pages
  // (`npm run test:pages`) run on their own.
  testIgnore: ['**/perf/**', '**/pages/**'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Drawing on the CPU, more than a few pages at once starve the driving tests, which steer by
  // feedback: four workers, and two on GitHub's runner, which has four cores for everything.
  workers: process.env.CI ? 2 : gpu ? 6 : 4,
  reporter: process.env.CI ? 'github' : 'list',
  // On the software renderer, with tests in parallel, the first frame can take several seconds,
  // so assertions wait longer than the 5 s default.
  // A test gets a minute (three for those marked slow): this machine is often busy with other
  // work, and a page that draws on the CPU slows down with it.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://localhost:4179',
    // Metal through ANGLE.
    ...(gpu ? { launchOptions: { args: ['--use-angle=metal', '--enable-gpu'] } } : {}),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4179 --strictPort',
    url: 'http://localhost:4179',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
