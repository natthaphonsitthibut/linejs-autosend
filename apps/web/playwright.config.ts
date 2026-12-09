import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Journeys run against the built app (pnpm build) with LINE faked and a throwaway PostgreSQL database.
// E2E_DATABASE_URL must point at a database the suite may wipe.
const port = Number(process.env['E2E_PORT'] ?? 4399);
// The test server's data folder. Set once in the main process so workers (which inherit the environment) and
// the server share it: journeys steer the fake LINE account through a control file there.
process.env['E2E_DATA_DIR'] ??= mkdtempSync(join(tmpdir(), 'linejs-autosend-e2e-'));
const dataDir = process.env['E2E_DATA_DIR'];
/** The OA channel secret the journeys set up and sign webhooks with, as LINE would. */
export const oaSecret = 'e2e-oa-channel-secret';
const databaseUrl =
  process.env['E2E_DATABASE_URL'] ?? 'postgres://postgres:postgres@127.0.0.1:5433/linejs_autosend_e2e';

export default defineConfig({
  testDir: './e2e',
  // One server, one database and one fake LINE account: journeys run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    // Locally use the installed Chrome; CI installs Playwright's Chromium.
    ...(process.env['CI'] ? {} : { channel: 'chrome' }),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
  ],
  webServer: {
    command: 'node dist/main.js',
    cwd: '../api',
    url: `http://127.0.0.1:${port}/api/auth/me`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      LINE_FAKE: '1',
      LINE_FAKE_STEP_MS: '1000',
      DATA_DIR: dataDir,
      // Seals the teams' OA secrets (a test value: 32 bytes; the fake OA replies nowhere).
      APP_SECRET_KEY: Buffer.from('e2e-only-key-for-sealing-oa-0032').toString('base64'),
    },
  },
  metadata: { databaseUrl },
});
