import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 100000,
  expect: { timeout: 12000 },
  use: {
    baseURL: 'http://127.0.0.1:4197',
    viewport: { width: 1060, height: 720 },
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'node src/server.js',
    url: 'http://127.0.0.1:4197/api/health',
    env: { DATABASE_URL: '', PORT: '4197', WORLD_TICK_MS: '200' },
    reuseExistingServer: false,
  },
});
