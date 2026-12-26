import { defineConfig } from '@playwright/test';

const GALLERY = 3100;
const FLOWS = 3101;
/**
 * A real browser User-Agent: Playwright's headless Chromium announces "HeadlessChrome", which the /api User-Agent guard
 * in proxy.ts (P2-S10a) refuses, so the gallery's client fetches and the flows' request calls would all be blocked.
 */
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const DB =
  process.env.E2E_DATABASE_URL ?? 'postgresql://hsc_owner:hsc_test_password@localhost:5433/hsc_e2e';

/** The flows run the app as the real database roles (global-setup.ts sets these passwords). */
const asRole = (role: string) => {
  const u = new URL(DB);
  u.username = role;
  u.password = 'hsc_test_password';
  return u.toString();
};

export default defineConfig({
  globalSetup: './e2e/global-setup.ts',
  testDir: './e2e',
  outputDir: './e2e/.results',
  reporter: [['list']],
  projects: [
    // Gate 1: the preview gallery (NEXT_PUBLIC_PREVIEW=1 compiles the *.preview.tsx routes; never in production).
    {
      name: 'gallery',
      testMatch: 'gate1.spec.ts',
      fullyParallel: true,
      use: {
        baseURL: `http://localhost:${GALLERY}`,
        locale: 'bn-BD',
        timezoneId: 'Asia/Dhaka',
        userAgent: CHROME_UA,
      },
    },
    // HTTP-level auth flows against the real app, real PostgreSQL and the real Better Auth. Serial: the
    // flows share one database and exercise per-account rate limits.
    {
      name: 'flows',
      testMatch: 'flows.spec.ts',
      fullyParallel: false,
      workers: 1,
      use: {
        baseURL: `http://localhost:${FLOWS}`,
        locale: 'bn-BD',
        timezoneId: 'Asia/Dhaka',
        userAgent: CHROME_UA,
      },
    },
  ],
  webServer: [
    {
      cwd: '../..',
      command: `pnpm --filter @hsc/web exec next dev --port ${GALLERY}`,
      url: `http://localhost:${GALLERY}/_preview`,
      env: { NEXT_PUBLIC_PREVIEW: '1', NEXT_DIST_DIR: '.next-gallery' },
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      cwd: '../..',
      command: `pnpm --filter @hsc/web exec next dev --port ${FLOWS}`,
      url: `http://localhost:${FLOWS}/login`,
      env: {
        NEXT_DIST_DIR: '.next-flows',
        DATABASE_URL: asRole('app_web'),
        BETTER_AUTH_URL: `http://localhost:${FLOWS}`,
        BETTER_AUTH_TRUSTED_ORIGINS: `http://localhost:${FLOWS}`,
        BETTER_AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-0123456789',
        AUDIT_IP_HASH_SECRET: 'e2e-audit-e2e-audit-e2e-audit-0123456789',
        SUPPORT_CONTACT: 'support@testcraftedu.com',
      },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
