import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import path from 'node:path';

type Shot = { entry: string; states: string[]; role?: string };
const SCREENS: Shot[] = [
  {
    entry: 'auth-01',
    states: [
      'idle',
      'loading',
      'invalid',
      'suspended',
      'account-not-linked',
      'reset-required',
      'rate-limited',
      'error',
      'offline',
    ],
  },
  { entry: 'auth-03', states: ['idle', 'loading', 'success', 'rate-limited', 'error', 'offline'] },
  {
    entry: 'auth-04',
    states: [
      'idle',
      'loading',
      'success',
      'expired',
      'mismatch',
      'too-short',
      'too-short-staff',
      'error',
      'offline',
    ],
  },
  {
    entry: 'auth-05',
    states: ['verifying', 'success', 'expired', 'resent', 'rate-limited', 'offline'],
  },
  { entry: 'auth-06', states: ['success', 'only-this', 'loading', 'error', 'offline', 'guest'] },
  { entry: 'ov-06', states: ['open'] },
  { entry: 'adm-01', states: ['success', 'loading', 'error', 'offline'] },
  { entry: 'sys-01', states: ['student', 'staff'] },
  { entry: 'sys-02', states: ['with-reference', 'no-reference'] },
  { entry: 'sys-03', states: ['student', 'CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'STAFF'] },
];
const VIEWPORTS = {
  '360': { width: 360, height: 740 },
  '1280': { width: 1280, height: 800 },
} as const;
const OUT = path.join(process.cwd(), 'gate1');

for (const s of SCREENS) {
  for (const [vp, size] of Object.entries(VIEWPORTS)) {
    for (const state of s.states) {
      // Every state at 360 px (design base); desktop only for the success-like first state, to keep the review set small.
      if (vp === '1280' && state !== s.states[0]) continue;
      test(`${s.entry} ${vp} ${state}`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(`/_preview/frame/${s.entry}?state=${state}&lang=bn`);
        await page.evaluate(() => document.fonts.ready);
        if (s.entry === 'ov-06') await expect(page.getByRole('dialog')).toBeVisible();
        // 360 px: no horizontal scroll.
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, 'horizontal overflow').toBeLessThanOrEqual(0);
        const axe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
          .analyze();
        expect(
          axe.violations.map(
            (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
          ),
        ).toEqual([]);
        await page.screenshot({
          path: path.join(OUT, `${s.entry}-${vp}-${state}.png`),
          fullPage: true,
        });
      });
    }
  }
}

// English variants of the key screens, and the admin role differences.
for (const entry of ['auth-01', 'auth-06', 'adm-01', 'sys-03']) {
  test(`${entry} 360 en`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS['360']);
    await page.goto(`/_preview/frame/${entry}?lang=en`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, `${entry}-360-en.png`), fullPage: true });
  });
}
for (const role of ['CONTENT_EDITOR', 'CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN']) {
  test(`adm-01 1280 role ${role}`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS['1280']);
    await page.goto(`/_preview/frame/adm-01?role=${role}`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, `adm-01-1280-role-${role}.png`), fullPage: true });
  });
}

test('kitchen sink contrast table has no failures', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  await page.goto('/_preview/kitchen');
  await expect(page.getByText('FAIL')).toHaveCount(0);
  await page.screenshot({ path: path.join(OUT, 'kitchen-1280.png'), fullPage: true });
});
