import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';

// `npm run test:pages`: the production build served under `/circuit/`, as GitHub Pages serves
// it (ADR 9), on its own port, so a path that skips the base shows up as a failed request.
export default defineConfig({
  ...base,
  testDir: 'e2e/pages',
  testIgnore: [],
  use: { ...base.use, baseURL: 'http://localhost:4180' },
  webServer: {
    command:
      'npm run build -- --base /circuit/ --outDir dist-pages && npx vite preview --base /circuit/ --outDir dist-pages --port 4180 --strictPort',
    url: 'http://localhost:4180/circuit/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
