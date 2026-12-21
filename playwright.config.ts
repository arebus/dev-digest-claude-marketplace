import { defineConfig } from '@playwright/test';

// Uses the system Chrome (no browser download). The site is built against the fixture marketplace.
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:4173', channel: 'chrome', permissions: ['clipboard-read', 'clipboard-write'] },
  webServer: {
    command:
      'node scripts/build-catalog.mjs --root scripts/__fixtures__/repo --out site/public && npm run build --workspace site && npm run preview --workspace site -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
