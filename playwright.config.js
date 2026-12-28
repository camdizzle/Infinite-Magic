import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 10000,
  use: { baseURL: 'http://localhost:4310' },
  webServer: { command: 'npm run build && node e2e/server.js', url: 'http://localhost:4310/api/status' },
});
