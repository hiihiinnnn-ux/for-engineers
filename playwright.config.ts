import { defineConfig, devices } from '@playwright/test';

const url = 'http://localhost:3111';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Keep the CPU-rendered WebKit runs from competing for the same CI cores.
  workers: process.env.CI ? 2 : 3,
  use: { baseURL: url, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', grepInvert: /@mobile/, use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-mobile', grep: /@mobile/, use: { ...devices['Pixel 7'] } },
    ...(process.env.FE_E2E_WEBKIT === '1' ? [{ name: 'webkit-mobile', grep: /@mobile/, use: { ...devices['iPhone 13'] } }] : []),
  ],
  webServer: [{
    command: 'npm run dev -- --port 3111',
    url,
    timeout: 120_000,
    env: {
      APP_ORIGIN: url, FE_MOCK_AI: '1', FE_ENABLE_GATEWAY: '0', FE_NEXT_DIST: '.next-e2e',
      FE_LOCAL_SESSION: process.env.FE_E2E_DATABASE_URL ? '1' : '0', FE_USE_DATABASE: process.env.FE_E2E_DATABASE_URL ? '1' : '0',
      ...(process.env.FE_E2E_DATABASE_URL ? { DATABASE_URL: process.env.FE_E2E_DATABASE_URL } : {}),
    },
  }, ...(process.env.FE_E2E_DATABASE_URL ? [{
    command: 'npm run dev -- --port 3112', url: 'http://localhost:3112', timeout: 120_000,
    env: {
      APP_ORIGIN: 'https://app.example.test', FE_NEXT_DIST: '.next-sso-test', FE_USE_DATABASE: '1',
      DATABASE_URL: process.env.FE_E2E_DATABASE_URL, MINI_APP_ID: 'b7b69a36-7b79-41ef-bfce-c94e0cc7951d',
      MINI_APP_SHARED_SECRET: 'synthetic-signing-input-for-browser-tests-only', FE_LOCAL_SESSION: '0', FE_MOCK_AI: '0',
    },
  }] : [])],
});
