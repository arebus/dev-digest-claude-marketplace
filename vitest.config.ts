import { defineConfig } from 'vitest/config';

export default defineConfig({
  // e2e/ belongs to Playwright; node_modules and dist are never ours.
  test: { include: ['scripts/**/*.test.mjs', 'site/src/**/*.test.ts'], exclude: ['**/node_modules/**', 'site/dist/**', 'e2e/**'] },
});
