import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export default defineConfig({
  testDir: './tests/browser', timeout: 120000, expect: { timeout: 15000 }, workers: 1,
  reporter: [['list']], outputDir: 'test-results',
  use: { baseURL: 'http://127.0.0.1:5173', viewport: { width: 1512, height: 982 },
    trace: 'off', screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.BROWSER_PATH || (existsSync(macChrome) ? macChrome : undefined) } },
  webServer: { command: 'npm run dev -- --port 5173', url: 'http://127.0.0.1:5173', reuseExistingServer: !process.env.CI },
});
