import { workspaceRoot } from '@nx/devkit';
import { nxE2EPreset } from '@nx/playwright/preset';
import { defineConfig, devices } from '@playwright/test';
import { join } from 'node:path';
import { API_ORIGIN, DATABASE_URL, WEB_ORIGIN } from './src/support/env';

/**
 * The built vyte-web and vyte-api against their own database `vyte_api_e2e`, see
 * docs/testing.md#end-to-end-tests. `nx e2e vyte-e2e` builds both apps first. The ports are those
 * of the dev servers, because the build puts the API address of apps/vyte-web/config into the web
 * app: stop the dev servers before a run.
 */
export default defineConfig({
  ...nxE2EPreset(import.meta.dirname, {
    testDir: './src',
    // In CI the report is uploaded as an artifact, a server waiting for a browser would hang.
    openHtmlReport: process.env['CI'] ? 'never' : 'on-failure',
  }),
  // One retry in CI against a flaky network, none locally: a flaky test should show up there.
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? 2 : undefined,
  use: {
    baseURL: WEB_ORIGIN,
    // The texts the tests look for are German; the server picks the language from the browser.
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'on-first-retry',
    // A step that cannot happen should fail with its own message, not with the test timeout.
    actionTimeout: 10_000,
  },
  webServer: [
    {
      name: 'vyte-api',
      // Started from the app folder like in the image, so seed/ and drizzle/ are found.
      command:
        'node ../../tools/scripts/create-database.mjs && node ../../dist/apps/vyte-api/scripts/migrate.js && node ../../dist/apps/vyte-api/index.js',
      cwd: join(workspaceRoot, 'apps/vyte-api'),
      url: `${API_ORIGIN}/health`,
      env: {
        NODE_ENV: 'development',
        CONFIG_PATH: 'config/e2e.json',
        DATABASE_URL,
        SESSION_SECRET: 'e2e-session-secret-at-least-32-characters',
      },
      // A running dev server would mean testing against the dev database.
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      name: 'vyte-web',
      command: 'node dist/apps/vyte-web/server/server.mjs',
      cwd: workspaceRoot,
      url: WEB_ORIGIN,
      env: { PORT: new URL(WEB_ORIGIN).port, NG_ALLOWED_HOSTS: 'localhost' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // Guests mostly open their link on a phone.
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
