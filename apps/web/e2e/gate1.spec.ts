import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import path from 'node:path';

type Shot = { entry: string; states: string[]; role?: string };
const SCREENS: Shot[] = [
  {
    entry: 'auth-02',
    states: [
      'idle',
      'loading',
      'invalid',
      'exists',
      'weak-password',
      'rate-limited',
      'error',
      'offline',
    ],
  },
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
  {
    entry: 'adm-02',
    states: ['success', 'hidden-above', 'loading', 'empty', 'error', 'offline', 'forbidden'],
  },
  { entry: 'adm-03', states: ['success', 'loading', 'error', 'offline', 'forbidden'] },
  {
    entry: 'adm-07',
    states: [
      'success',
      'selected',
      'needs-chapter',
      'read-only',
      'loading',
      'empty',
      'error',
      'offline',
      'forbidden',
    ],
  },
  {
    entry: 'adm-08',
    states: [
      'cq',
      'mcq',
      'multiple-completion',
      'passage',
      'table-svg',
      'printed',
      'width-390',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
  },
  // P2-S9a: content admin core.
  {
    entry: 'adm-09',
    states: ['mcq', 'cq', 'from-reports', 'conflict', 'loading', 'error', 'offline', 'forbidden'],
  },
  { entry: 'adm-10', states: ['mcq', 'cq', 'passage', 'error', 'offline', 'forbidden'] },
  {
    entry: 'adm-11',
    states: [
      'success',
      'filtered',
      'form-create',
      'form-edit',
      'form-error',
      'loading',
      'empty',
      'error',
      'offline',
      'forbidden',
    ],
  },
  {
    entry: 'adm-12',
    states: ['success', 'no-merge', 'loading', 'empty', 'error', 'offline', 'forbidden'],
  },
  { entry: 'adm-13', states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'] },
  { entry: 'ov-21', states: ['open', 'draft'] },
  { entry: 'ov-22', states: ['impact', 'no-impact'] },
  { entry: 'ov-23', states: ['diff', 'restore', 'restore-key-change'] },
  { entry: 'ov-24', states: ['list', 'none'] },
  { entry: 'ov-25', states: ['list', 'none'] },
  { entry: 'ov-26', states: ['member', 'none'] },
  { entry: 'ov-27', states: ['merge', 'merge-blocked', 'variant'] },
  { entry: 'ov-28', states: ['form', 'preview', 'done', 'error'] },
  {
    entry: 'ov-01',
    states: [
      'create-subject',
      'create-chapter',
      'edit-chapter',
      'edit-topic',
      'field-errors',
      'form-error',
      'saving',
      'unsaved-prompt',
      'offline',
    ],
  },
  { entry: 'ov-02', states: ['impact', 'no-impact', 'loading', 'error', 'offline'] },
  { entry: 'ov-03', states: ['create', 'edit', 'field-errors', 'saving', 'offline'] },
  {
    entry: 'adm-04',
    states: [
      'upload',
      'already-imported',
      'file-error',
      'validating',
      'review',
      'review-clean',
      'committing',
      'committed',
      'error',
      'offline',
      'forbidden',
    ],
  },
  { entry: 'adm-05', states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'] },
  {
    entry: 'adm-06',
    states: [
      'success',
      'clean',
      'rolled-back',
      'committing',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
  },
  {
    entry: 'ov-04',
    states: ['duplicate', 'decided', 'reason-needed', 'saving', 'error-row', 'loading', 'offline'],
  },
  {
    entry: 'ov-05',
    states: [
      'preview',
      'name-typed',
      'archive-only',
      'loading',
      'error',
      'working',
      'done',
      'offline',
    ],
  },
  {
    entry: 'pub-01',
    states: [
      'guest',
      'signed-in',
      'no-boards',
      'recent',
      'strips-loading',
      'strips-error',
      'goal-met',
    ],
  },
  { entry: 'pub-02', states: ['success', 'recent'] },
  { entry: 'pub-03', states: ['success', 'empty'] },
  { entry: 'pub-04', states: ['success', 'empty'] },
  { entry: 'pub-05', states: ['success', 'single-paper'] },
  {
    entry: 'pub-06',
    states: [
      'mcq',
      'cq',
      'single-paper',
      'empty-section',
      'loading-more',
      'more-error',
      'status-dots',
    ],
  },
  {
    entry: 'pub-07',
    states: [
      'mcq',
      'mcq-revealed',
      'multiple-completion',
      'passage',
      'cq',
      'cq-revealed',
      'loading',
      'in-exam',
      'rate-limited',
      'changed',
      'error',
      'offline',
    ],
  },
  { entry: 'pub-08', states: ['success'] },
  { entry: 'pub-09', states: ['success', 'single-paper'] },
  { entry: 'pub-10', states: ['success'] },
  { entry: 'pub-11', states: ['success', 'locked', 'empty', 'loading-more', 'more-error'] },
  { entry: 'pub-12', states: ['success', 'empty'] },
  {
    entry: 'pub-13',
    states: [
      'signed-in',
      'guest',
      'start',
      'loading',
      'empty',
      'too-short',
      'needs-scope',
      'rate-limited',
      'error',
      'offline',
    ],
  },
  { entry: 'ov-07', states: ['open', 'offline'] },
  { entry: 'ov-08', states: ['search', 'chapter'] },
  { entry: 'pub-15', states: ['success'] },
  {
    entry: 'pub-07-check',
    states: ['idle', 'selected', 'checked-wrong', 'checked-correct', 'offline'],
  },
  { entry: 'stu-01', states: ['signed-in', 'guest', 'guest-login-sheet', 'empty'] },
  { entry: 'stu-03', states: ['populated', 'empty', 'guest', 'loading', 'error'] },
  { entry: 'stu-04', states: ['idle', 'start-sheet'] },
  {
    entry: 'stu-05',
    states: ['ready', 'resume', 'model', 'model-not-yet', 'model-closed', 'model-used'],
  },
  {
    entry: 'stu-06',
    states: [
      'question',
      'answered-marked',
      'timer-low',
      'offline',
      'grid',
      'submit-confirm',
      'leave-confirm',
      'device-switch',
      'superseded',
      'ranked',
      'no-storage',
      'loading',
      'error',
    ],
  },
  {
    entry: 'stu-07',
    states: ['ready', 'empty', 'late-sync', 'waiting', 'running', 'loading', 'error'],
  },
  { entry: 'stu-08', states: ['all', 'wrong-only', 'empty-wrong', 'waiting', 'loading', 'error'] },
  {
    entry: 'stu-11',
    states: ['populated', 'undo-toast', 'empty', 'filtered-empty', 'offline', 'error'],
  },
  { entry: 'stu-12', states: ['populated', 'at-limit', 'empty', 'offline', 'error'] },
  { entry: 'stu-15', states: ['idle', 'saved', 'invalid', 'error', 'offline'] },
  { entry: 'ov-20', states: ['open', 'failed'] },
  { entry: 'stu-13', states: ['populated', 'loading', 'empty', 'offline', 'error'] },
  { entry: 'stu-09', states: ['populated', 'new-student', 'loading', 'offline', 'error'] },
  { entry: 'stu-10', states: ['populated', 'empty', 'loading', 'offline', 'error'] },
  {
    entry: 'stu-14',
    states: ['populated', 'expanded', 'empty', 'loading', 'offline', 'error'],
  },
  { entry: 'adm-14', states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'] },
  {
    entry: 'ov-11',
    states: [
      'open',
      'picked',
      'sending',
      'throttle-guest',
      'throttle-user',
      'failed',
      'done',
      'merged',
      'offline',
    ],
  },
  {
    entry: 'adm-23',
    states: ['success', 'create', 'loading', 'empty', 'error', 'offline', 'forbidden'],
  },
  {
    entry: 'adm-24',
    states: ['draft', 'published', 'empty', 'loading', 'error', 'offline', 'forbidden'],
  },
  { entry: 'ov-42', states: ['results', 'loading', 'empty', 'error'] },
  { entry: 'ov-43', states: ['open', 'error'] },
  {
    entry: 'adm-15',
    states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'],
  },
  {
    entry: 'adm-16',
    states: [
      'pending',
      'under-paid',
      'approved',
      'rejected',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
  },
  { entry: 'adm-17', states: ['success', 'loading', 'error', 'offline', 'forbidden'] },
  {
    entry: 'adm-18',
    states: [
      'edit',
      'new',
      'free',
      'saved',
      'validation',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
  },
  { entry: 'adm-19', states: ['success', 'empty', 'loading', 'error', 'offline', 'forbidden'] },
  { entry: 'ov-33', states: ['grant', 'revoke', 'error'] },
  { entry: 'ov-36', states: ['open', 'reason-required', 'error'] },
  { entry: 'ov-37', states: ['open', 'error'] },
  { entry: 'ov-38', states: ['open', 'error'] },
  { entry: 'ov-39', states: ['open', 'conflict'] },
  { entry: 'ov-40', states: ['open', 'error'] },
  { entry: 'ov-41', states: ['new', 'edit', 'error'] },
  // P2-S9b: users, notices, settings, audit log and their overlays (OV-29..OV-32, OV-44).
  { entry: 'adm-20', states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'] },
  {
    entry: 'adm-21',
    states: [
      'student',
      'editor',
      'suspended',
      'super-admin',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
  },
  { entry: 'adm-22', states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'] },
  {
    entry: 'adm-25',
    states: ['success', 'stored-invalid', 'loading', 'error', 'offline', 'forbidden'],
  },
  {
    entry: 'adm-26',
    states: ['all', 'own', 'loading', 'empty', 'error', 'offline', 'forbidden'],
  },
  { entry: 'ov-29', states: ['number', 'text', 'switch-impact', 'switch-clean', 'error'] },
  { entry: 'ov-30', states: ['new', 'edit', 'error'] },
  { entry: 'ov-31', states: ['editor', 'student', 'error'] },
  { entry: 'ov-32', states: ['suspend', 'restore', 'error'] },
  { entry: 'ov-44', states: ['open'] },
  { entry: 'ov-34', states: ['open', 'reason-required', 'duplicate', 'fixed'] },
  { entry: 'ov-35', states: ['open', 'failed'] },
  {
    entry: 'stu-02',
    states: [
      'question',
      'checked-wrong',
      'cq',
      'summary',
      'loading',
      'empty',
      'guest-limit',
      'rate-limited',
      'error',
    ],
  },
  { entry: 'pub-14', states: ['success', 'empty', 'loading', 'offline', 'error', 'guest-sheet'] },
  {
    entry: 'stu-16',
    states: [
      'form',
      'unverified',
      'no-account',
      'unavailable',
      'done',
      'field-errors',
      'duplicate',
      'pending-cap',
      'rate-limited',
      'first-time-used',
      'first-time-pending',
      'first-time-refused',
      'submitting',
      'offline',
      'loading',
    ],
  },
  { entry: 'stu-17', states: ['populated', 'empty', 'loading', 'offline', 'error'] },
  {
    entry: 'ov-12',
    states: ['bookmarks', 'exams', 'mistakes', 'model-test', 'practice-checks', 'cq-answers'],
  },
  { entry: 'ov-13', states: ['open', 'sent', 'rate-limited', 'failed', 'offline'] },
  { entry: 'ov-09', states: ['open'] },
  { entry: 'ov-10', states: ['open'] },
  { entry: 'sys-01', states: ['student', 'staff'] },
  { entry: 'sys-02', states: ['with-reference', 'no-reference'] },
  { entry: 'sys-03', states: ['student', 'CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'STAFF'] },
];
/** Overlay entries must actually open their dialog (a screenshot of a closed overlay proves nothing). */
const OVERLAYS = new Set([
  'ov-21',
  'ov-22',
  'ov-23',
  'ov-27',
  'ov-28',
  'ov-01',
  'ov-02',
  'ov-03',
  'ov-04',
  'ov-05',
  'ov-06',
  'ov-07',
  'ov-08',
  'ov-09',
  'ov-10',
  'ov-20',
  'ov-11',
  'ov-34',
  'ov-35',
  'ov-33',
  'ov-36',
  'ov-37',
  'ov-38',
  'ov-39',
  'ov-40',
  'ov-41',
  'ov-42',
  'ov-43',
  'ov-29',
  'ov-30',
  'ov-31',
  'ov-32',
  'ov-44',
  'ov-12',
  'ov-13',
]);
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
        if (OVERLAYS.has(s.entry)) await expect(page.getByRole('dialog')).toBeVisible();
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
for (const entry of [
  'auth-01',
  'auth-06',
  'adm-01',
  'adm-02',
  'adm-03',
  'adm-07',
  'adm-09',
  'adm-11',
  'adm-12',
  'adm-13',
  'ov-21',
  'ov-27',
  'ov-28',
  'ov-01',
  'sys-03',
  'adm-04',
  'adm-05',
  'adm-06',
  'ov-04',
  'ov-05',
  'pub-01',
  'pub-02',
  'pub-06',
  'pub-07',
  'pub-11',
  'pub-13',
  'ov-07',
  'pub-15',
  'stu-01',
  'stu-02',
  'stu-03',
  'stu-06',
  'stu-07',
  'stu-08',
  'stu-11',
  'stu-12',
  'stu-15',
  'stu-13',
  'stu-09',
  'stu-10',
  'stu-14',
  'adm-14',
  'adm-23',
  'adm-24',
  'adm-15',
  'adm-16',
  'adm-17',
  'adm-18',
  'adm-19',
  'adm-20',
  'adm-21',
  'adm-22',
  'adm-25',
  'adm-26',
  'ov-29',
  'ov-31',
  'ov-44',
  'auth-02',
]) {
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

// Content Admin sees the tree; Content Editor (B.1 criterion 9), Admin and Student get the 403 page.
for (const entry of ['adm-02', 'adm-03']) {
  for (const role of ['CONTENT_ADMIN', 'SUPER_ADMIN', 'CONTENT_EDITOR', 'ADMIN', 'STUDENT']) {
    test(`${entry} 360 role ${role}`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS['360']);
      await page.goto(`/_preview/frame/${entry}?role=${role}`);
      await page.evaluate(() => document.fonts.ready);
      const allowed = role === 'CONTENT_ADMIN' || role === 'SUPER_ADMIN';
      await expect(page.getByRole('button', { name: /নতুন/ })).toHaveCount(allowed ? 1 : 0);
      if (!allowed && role !== 'STUDENT')
        await expect(page.getByText('এটা কনটেন্ট অ্যাডমিনের কাজ')).toBeVisible();
      await page.screenshot({
        path: path.join(OUT, `${entry}-360-role-${role}.png`),
        fullPage: true,
      });
    });
  }
}

// Model tests (ADM-23/24, P2-S6b): Content Admin, Admin and Super Admin; Content Editor and Student get the 403 page.
for (const entry of ['adm-23', 'adm-24']) {
  for (const role of ['CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'CONTENT_EDITOR', 'STUDENT']) {
    test(`${entry} 360 role ${role}`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS['360']);
      await page.goto(`/_preview/frame/${entry}?role=${role}`);
      await page.evaluate(() => document.fonts.ready);
      const allowed = role === 'CONTENT_ADMIN' || role === 'ADMIN' || role === 'SUPER_ADMIN';
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByText('এটা কনটেন্ট অ্যাডমিনের কাজ')).toHaveCount(allowed ? 0 : 1);
      await page.screenshot({
        path: path.join(OUT, `${entry}-360-role-${role}.png`),
        fullPage: true,
      });
    });
  }
}

// Payments, plans and receiving accounts (ADM-15..ADM-19, P2-S8b): Admin and Super Admin only; Content Admin, Content
// Editor and Student get the shared 403 page (the routes answer 403 as well, see the route-manifest tests).
for (const entry of ['adm-15', 'adm-16', 'adm-17', 'adm-18', 'adm-19']) {
  for (const role of ['ADMIN', 'SUPER_ADMIN', 'CONTENT_ADMIN', 'CONTENT_EDITOR', 'STUDENT']) {
    test(`${entry} 360 role ${role}`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS['360']);
      await page.goto(`/_preview/frame/${entry}?role=${role}`);
      await page.evaluate(() => document.fonts.ready);
      const allowed = role === 'ADMIN' || role === 'SUPER_ADMIN';
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByText('এটা অ্যাডমিনের কাজ')).toHaveCount(allowed ? 0 : 1);
    });
  }
}

// Users, user detail and notices (ADM-20..ADM-22, P2-S9b): Admin and Super Admin only; Content Admin, Content Editor and
// Student get the shared 403 page.
for (const entry of ['adm-20', 'adm-21', 'adm-22', 'ov-32']) {
  for (const role of ['ADMIN', 'SUPER_ADMIN', 'CONTENT_ADMIN', 'CONTENT_EDITOR', 'STUDENT']) {
    test(`${entry} 360 role ${role}`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS['360']);
      const state = entry === 'ov-32' ? '&state=suspend' : '';
      await page.goto(`/_preview/frame/${entry}?role=${role}${state}`);
      await page.evaluate(() => document.fonts.ready);
      const allowed = role === 'ADMIN' || role === 'SUPER_ADMIN';
      await expect(page.getByText('এটা অ্যাডমিনের কাজ')).toHaveCount(allowed ? 0 : 1);
    });
  }
}

// Settings and the role dialog (ADM-25, OV-29, OV-31): Super Admin only; an Admin is told it needs a Super Admin.
for (const entry of ['adm-25', 'ov-29', 'ov-31']) {
  for (const role of ['SUPER_ADMIN', 'ADMIN', 'CONTENT_ADMIN', 'STUDENT']) {
    test(`${entry} 360 role ${role}`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS['360']);
      const state = entry === 'ov-29' ? '&state=number' : entry === 'ov-31' ? '&state=editor' : '';
      await page.goto(`/_preview/frame/${entry}?role=${role}${state}`);
      await page.evaluate(() => document.fonts.ready);
      const allowed = role === 'SUPER_ADMIN';
      await expect(page.getByText('এটা সুপার অ্যাডমিনের কাজ')).toHaveCount(allowed ? 0 : 1);
    });
  }
}

// The audit log (ADM-26): Content Admin (own actions), Admin and Super Admin. The CSV button is Super Admin only.
for (const role of ['SUPER_ADMIN', 'ADMIN', 'CONTENT_ADMIN', 'CONTENT_EDITOR', 'STUDENT']) {
  test(`adm-26 360 role ${role}`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS['360']);
    await page.goto(`/_preview/frame/adm-26?role=${role}&state=all`);
    await page.evaluate(() => document.fonts.ready);
    const allowed = role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'CONTENT_ADMIN';
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByTestId('audit-rows')).toHaveCount(allowed ? 1 : 0);
    await expect(page.getByRole('link', { name: 'CSV এক্সপোর্ট' })).toHaveCount(
      role === 'SUPER_ADMIN' ? 1 : 0,
    );
    // A Content Admin gets no actor picker: the log is theirs only.
    await expect(page.getByLabel('কে করেছে')).toHaveCount(
      role === 'CONTENT_ADMIN' || !allowed ? 0 : 1,
    );
    await page.screenshot({
      path: path.join(OUT, `adm-26-360-role-${role}.png`),
      fullPage: true,
    });
  });
}

// ADM-21: only a Super Admin gets the role dialog button; an Admin still suspends and grants.
for (const [role, roles] of [
  ['SUPER_ADMIN', 1],
  ['ADMIN', 0],
] as const) {
  test(`adm-21 1280 role ${role}: role button ${roles ? 'shown' : 'hidden'}`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS['1280']);
    await page.goto(`/_preview/frame/adm-21?role=${role}&state=student`);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('button', { name: 'ভূমিকা বদলাও' })).toHaveCount(roles);
    await expect(page.getByRole('button', { name: 'সাসপেন্ড করো' })).toHaveCount(1);
    // The full email is on this page, never the masked form.
    await expect(page.getByText('rafi@example.com')).toBeVisible();
    await page.screenshot({
      path: path.join(OUT, `adm-21-1280-role-${role}.png`),
      fullPage: true,
    });
  });
}

test('adm-20: the list shows masked emails only', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['360']);
  await page.goto('/_preview/frame/adm-20?state=success&role=ADMIN');
  await expect(page.getByTestId('user-row').first()).toContainText('•••@example.com');
  await expect(page.getByText('rafi@example.com')).toHaveCount(0);
});

test('ov-29: turning a verification switch on shows how many published questions would fail', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS['360']);
  await page.goto('/_preview/frame/ov-29?state=switch-impact&role=SUPER_ADMIN');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('impact')).toContainText('৪২');
  await expect(dialog.getByTestId('impact')).toContainText('আনপাবলিশ হবে না');
  await page.goto('/_preview/frame/ov-29?state=switch-clean&role=SUPER_ADMIN');
  await expect(page.getByRole('dialog').getByTestId('impact')).toContainText(
    'সব প্রকাশিত প্রশ্ন এই নিয়ম পূরণ করে',
  );
});

test('ov-44: ? opens the keyboard shortcuts list and Esc closes it', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  await page.goto('/_preview/frame/adm-20?state=success&role=ADMIN');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Shift+Slash');
  const dialog = page.getByRole('dialog', { name: 'কীবোর্ড শর্টকাট' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('এই তালিকা খোলো');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Typing a question mark in a field must not open it.
  await page.getByLabel('খোঁজো').fill('?');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

// Imports are Content Admin and Super Admin only (B.1 criterion 9); everyone else gets the shared 403 page.
for (const entry of ['adm-04', 'adm-05', 'adm-06']) {
  for (const role of ['CONTENT_ADMIN', 'SUPER_ADMIN', 'CONTENT_EDITOR', 'ADMIN', 'STUDENT']) {
    test(`${entry} 360 role ${role}`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS['360']);
      await page.goto(`/_preview/frame/${entry}?role=${role}`);
      await page.evaluate(() => document.fonts.ready);
      const allowed = role === 'CONTENT_ADMIN' || role === 'SUPER_ADMIN';
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByText('এটা কনটেন্ট অ্যাডমিনের কাজ')).toHaveCount(allowed ? 0 : 1);
    });
  }
}

test('imports 1280: wizard review, history and report side by side with the rail', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  for (const [entry, state] of [
    ['adm-04', 'review'],
    ['adm-05', 'success'],
    ['adm-06', 'success'],
    ['ov-04', 'duplicate'],
    ['ov-05', 'preview'],
  ] as const) {
    await page.goto(`/_preview/frame/${entry}?state=${state}`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.join(OUT, `${entry}-1280-${state}-full.png`),
      fullPage: true,
    });
  }
});

test('ov-04: choosing আলাদা asks for a reason and will not save without one', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['360']);
  await page.goto('/_preview/frame/ov-04?state=duplicate&lang=bn');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: /আলাদা/ }).check();
  await dialog.getByRole('button', { name: 'সিদ্ধান্ত সেভ করো' }).click();
  await expect(dialog.getByText('কেন আলাদা, লিখে দাও')).toBeVisible();
});

test('adm-06: the error-type filter exists only when there are errors, and narrows the list', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS['360']);
  await page.goto('/_preview/frame/adm-06?state=success&lang=bn');
  const group = page.getByRole('group', { name: 'ভুলের ধরন' });
  await expect(group).toBeVisible();
  await group.getByRole('button', { name: /সূত্রে ভুল/ }).click();
  await expect(page.getByRole('button', { name: /প্রশ্ন ৭/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /প্রশ্ন ১/ })).toHaveCount(0); // the other rows are gone
  await page.goto('/_preview/frame/adm-06?state=clean&lang=bn');
  await expect(page.getByRole('group', { name: 'ভুলের ধরন' })).toHaveCount(0);
});

test('ov-05: the rollback button stays off until the file name is typed', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['360']);
  await page.goto('/_preview/frame/ov-05?state=preview&lang=bn');
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'রোলব্যাক নিশ্চিত করো' });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('textbox').fill('chemistry2-batch-2026-12-21.json');
  await expect(confirm).toBeEnabled();
});

test('adm-02 1280 with a drawer open (desktop)', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  await page.goto('/_preview/frame/ov-01?state=create-subject');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path: path.join(OUT, 'ov-01-1280-create-subject.png'), fullPage: true });
});

test('adm-02: reorder by keyboard-reachable buttons, rename, and the drawer fills the slug', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS['360']);
  await page.goto('/_preview/frame/adm-02?lang=en');
  // open the actions of Chemistry and move it up: it goes above Physics
  await page.getByRole('button', { name: 'Actions for Chemistry' }).click();
  await page.getByRole('button', { name: 'Move up' }).click();
  const order = await page.locator('p[lang="en"]').allTextContents();
  expect(order.indexOf('Chemistry')).toBeLessThan(order.indexOf('Physics'));
  // the drawer opens from the top-level button and auto-generates the slug from the English name
  await page.getByRole('button', { name: 'Add new' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Name (English)').fill('Higher Maths');
  await expect(dialog.getByLabel('URL name')).toHaveValue('higher-maths');
  // dirty close asks first
  await page.keyboard.press('Escape');
  await expect(dialog.getByText('Close without saving?')).toBeVisible();
});

test('kitchen sink contrast table has no failures', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  await page.goto('/_preview/kitchen');
  await expect(page.getByText('FAIL')).toHaveCount(0);
  await page.screenshot({ path: path.join(OUT, 'kitchen-1280.png'), fullPage: true });
});

// P2-S7 carry-over (PR #42): OV-15 "জমা দাও" must hand over to OV-16 and STAY open. The grid <dialog>'s native close
// event fires after the next render; it used to reset the sheet state and shut OV-16 a frame after it opened. Only a
// real browser fires that event, so this is checked here, after a wait that outlasts it (not with a retrying matcher,
// which could pass in the instant OV-16 is open).
test('stu-06 grid: "জমা দাও" opens OV-16 and it stays open', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['360']);
  await page.goto('/_preview/frame/stu-06?state=grid&lang=bn');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByTestId('exam-grid')).toBeVisible();
  await page
    .locator('dialog:has([data-testid="exam-grid"])')
    .getByRole('button', { name: 'জমা দাও' })
    .click();
  await page.waitForTimeout(400);
  const sheets = await page.evaluate(() =>
    [...document.querySelectorAll('dialog')].map((d) => ({
      open: d.open,
      confirm: !!d.querySelector('[data-testid="submit-counts"]'),
      grid: !!d.querySelector('[data-testid="exam-grid"]'),
    })),
  );
  expect(sheets.find((d) => d.confirm)?.open, 'OV-16 is open').toBe(true);
  expect(sheets.find((d) => d.grid)?.open, 'OV-15 is closed').toBe(false);
});

// P2-S9a: who sees what. Admin reads ADM-07 but cannot edit; ADM-11 is Content Admin / Super Admin only.
for (const [entry, roles] of [
  ['adm-07', ['CONTENT_EDITOR', 'ADMIN', 'STUDENT']],
  ['adm-09', ['CONTENT_EDITOR', 'ADMIN']],
  ['adm-11', ['CONTENT_ADMIN', 'SUPER_ADMIN', 'CONTENT_EDITOR', 'ADMIN']],
  ['adm-12', ['CONTENT_ADMIN', 'CONTENT_EDITOR', 'ADMIN']],
] as const) {
  for (const role of roles) {
    test(`${entry} 360 role ${role}`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS['360']);
      await page.goto(`/_preview/frame/${entry}?role=${role}`);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: path.join(OUT, `${entry}-360-role-${role}.png`),
        fullPage: true,
      });
    });
  }
}

test('adm-07: J and K move the highlighted row, X selects it and the bulk bar appears', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  await page.goto('/_preview/frame/adm-07?state=success&lang=en');
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press('j');
  await page.keyboard.press('x');
  await expect(page.locator('tr[aria-current="true"]')).toHaveCount(1);
  await expect(page.getByRole('toolbar')).toBeVisible();
  await page.keyboard.press('j');
  await page.keyboard.press('k'); // back on the first row
  await page.keyboard.press('x'); // deselect it
  await expect(page.getByRole('toolbar')).toHaveCount(0);
});

test('adm-07 read-only: no selection boxes and no bulk bar', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  await page.goto('/_preview/frame/adm-07?state=read-only&lang=en');
  await expect(page.locator('input[type="checkbox"][aria-label^="Select"]')).toHaveCount(0);
  await page.keyboard.press('j');
  await page.keyboard.press('x');
  await expect(page.getByRole('toolbar')).toHaveCount(0);
});

test('adm-09: typing in the editor flags unsaved changes', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  await page.goto('/_preview/frame/adm-09?state=mcq&lang=en');
  await page.evaluate(() => document.fonts.ready);
  const stem = page.getByLabel('Stem');
  await stem.fill('changed stem');
  await expect(page.getByText('You have unsaved changes')).toBeVisible();
});

test('adm-11: the single-paper form hides the set code for board papers', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['1280']);
  await page.goto('/_preview/frame/adm-11?state=form-create&lang=en');
  await page.evaluate(() => document.fonts.ready);
  const dialog = page.getByRole('dialog', { name: 'New paper' });
  await expect(dialog).toBeVisible();
  // A board paper is one canonical source: no set or unit code is offered (board_paper_no_set).
  await expect(dialog.getByLabel('Set code (optional)')).toHaveCount(0);
  await dialog.getByLabel('Exam type').selectOption('ADMISSION');
  await expect(dialog.getByLabel('Set code (optional)')).toBeVisible();
  await dialog.getByLabel('Exam type').selectOption('HSC_BOARD');
  await expect(dialog.getByLabel('Set code (optional)')).toHaveCount(0);
});

test('adm-11: editing a paper shows its identity read-only', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS['360']);
  await page.goto('/_preview/frame/adm-11?state=form-edit&lang=en');
  await page.evaluate(() => document.fonts.ready);
  const dialog = page.getByRole('dialog', { name: 'Edit paper details' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('cannot be changed here')).toBeVisible();
  await expect(dialog.getByLabel('Set code (optional)')).toHaveCount(0);
  await expect(dialog.getByLabel('Expected number of questions (optional)')).toBeVisible();
});
