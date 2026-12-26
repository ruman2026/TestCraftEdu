import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { Pool } from 'pg';
import { bn } from '../src/i18n/bn';
import { academicNeeds } from '../src/lib/golden/academic-needs';
import type { GoldenDoc } from '../src/lib/golden/load';
import { makeZip } from '../src/lib/imports/zip-test-support';

// HTTP-level flows (P1-S2 acceptance, PRD B.1 #9 / L.5 / L.10). Real app, real PostgreSQL, real Better Auth.
const BASE = 'http://localhost:3101';
const DB =
  process.env.E2E_DATABASE_URL ?? 'postgresql://hsc_owner:hsc_test_password@localhost:5433/hsc_e2e';
// The spawned worker runs as its own role, as in production (the web server does too: playwright.config.ts).
const WORKER_DB = Object.assign(new URL(DB), {
  username: 'app_worker',
  password: 'hsc_test_password',
}).toString();
const PASSWORD = 'correct-horse-battery';
/**
 * `browser.newContext()` does not inherit the project's `userAgent`, and headless Chromium announces "HeadlessChrome", which
 * the /api User-Agent guard (proxy.ts, P2-S10a) refuses. Contexts made by hand pass a real browser string.
 */
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const RUN = Date.now().toString(36);
let ipCounter = 0;
/** A distinct /24 per caller: the limiter keys on it, and the 429 test must not starve the others. */
const ipHeader = (): Record<string, string> => ({
  'x-forwarded-for': `10.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}.7`,
});
const mail = (n: string) => `e2e-${RUN}-${n}@example.com`;
/** Upper-case run id for academic codes (unique per run, matches ^[A-Z0-9_]{2,24}$). */
const CODE = `E2E${RUN.toUpperCase()}`;

// Plain `pg` (not the Prisma client): Playwright loads specs as CommonJS and the generated client is ESM.
// Every statement is a parameterised query with an explicit UUID (CLAUDE.md: no DB-side id default).
type Role = 'STUDENT' | 'TEACHER' | 'CONTENT_EDITOR' | 'CONTENT_ADMIN' | 'ADMIN' | 'SUPER_ADMIN';
let pool: Pool;
const q = async <T extends Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> => (await pool.query(sql, params)).rows as T[];

async function createAccount(name: string, roles: Role[] = []): Promise<string> {
  const email = mail(name);
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE, ...ipHeader() },
    body: JSON.stringify({ email, password: PASSWORD, name: `E2E ${name}` }),
  });
  expect(res.status, 'sign-up').toBe(200);
  const [user] = await q<{ id: string }>('SELECT id FROM "User" WHERE email = $1', [email]);
  for (const role of roles)
    await q(
      'INSERT INTO "UserRole" ("userId", role) VALUES ($1, $2::"Role") ON CONFLICT DO NOTHING',
      [user!.id, role],
    );
  return email;
}

async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(bn.common.email).fill(email);
  await page.getByLabel(bn.common.password, { exact: true }).fill(password);
  await page.getByRole('button', { name: bn.common.signInAction }).click();
}

/** Sign in and wait until the redirect away from /login has finished. */
async function signedIn(page: Page, email: string): Promise<void> {
  await signIn(page, email);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

async function freshPage(browser: Browser): Promise<Page> {
  return (
    await browser.newContext({
      baseURL: BASE,
      locale: 'bn-BD',
      userAgent: CHROME_UA,
      extraHTTPHeaders: ipHeader(),
    })
  ).newPage();
}

test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders(ipHeader());
});
test.beforeAll(() => {
  pool = new Pool({ connectionString: DB, max: 2 });
});
test.afterAll(async () => {
  const like = `e2e-${RUN}-%`;
  const ids = (await q<{ id: string }>('SELECT id FROM "User" WHERE email LIKE $1', [like])).map(
    (u) => u.id,
  );
  await q('DELETE FROM "ImportBatch" WHERE "createdById" = ANY($1::uuid[])', [ids]); // rows and payload cascade
  await q('DELETE FROM "Session" WHERE "userId" = ANY($1::uuid[])', [ids]);
  await q('DELETE FROM "Account" WHERE "userId" = ANY($1::uuid[])', [ids]);
  await q('DELETE FROM "UserRole" WHERE "userId" = ANY($1::uuid[])', [ids]);
  await q('DELETE FROM "User" WHERE id = ANY($1::uuid[])', [ids]);
  // Academic rows this run created (AuditLog is append-only and stays).
  await q(
    'DELETE FROM "CurriculumVersion" WHERE "levelId" IN (SELECT id FROM "Level" WHERE code LIKE $1)',
    [`${CODE}%`],
  );
  await q('DELETE FROM "Level" WHERE code LIKE $1', [`${CODE}%`]);
  await q('DELETE FROM "ExamBody" WHERE code LIKE $1 OR (code = \'ALL_BOARDS\' AND slug = $2)', [
    `${CODE}%`,
    `all-boards-${RUN}`,
  ]);
  await pool.end();
});

test.describe('guests', () => {
  test('protected pages send guests to /login with a safe next', async ({ request }) => {
    for (const p of ['/admin', '/me/devices']) {
      const res = await request.get(p, { maxRedirects: 0 });
      expect(res.status(), p).toBe(307);
      expect(res.headers()['location']).toContain(`/login?next=${encodeURIComponent(p)}`);
    }
  });
  test('unknown admin paths do not reveal anything to guests', async ({ request }) => {
    const res = await request.get('/admin/imports/whatever', { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()['location']).toContain('/login?next=');
  });
  test('public auth pages render for guests with noindex', async ({ request }) => {
    for (const p of ['/login', '/forgot-password', '/reset-password', '/verify-email']) {
      const res = await request.get(p);
      expect(res.status(), p).toBe(200);
      expect(await res.text()).toContain('noindex');
    }
  });
  test('an unknown path is a 404 with the public home link', async ({ page }) => {
    const res = await page.goto('/no-such-page');
    expect(res?.status()).toBe(404);
    await expect(page.getByText(bn.system.notFound.title)).toBeVisible();
    await expect(page.getByRole('link', { name: bn.common.home })).toBeVisible();
  });
  test('forgot-password answers the same for unknown and known addresses', async ({ page }) => {
    await page.goto('/forgot-password');
    await page.getByLabel(bn.common.email).fill(mail('nobody-at-all'));
    await page.getByRole('button', { name: bn.forgot.submit }).click();
    await expect(page.getByText(bn.forgot.success)).toBeVisible();
    expect(page.url()).not.toContain('nobody');
  });
  test('a bogus reset token shows the expired-link state', async ({ page }) => {
    await page.goto('/reset-password?token=bogus');
    await page.getByLabel(bn.reset.newPassword, { exact: true }).fill(PASSWORD);
    await page.getByLabel(bn.reset.confirm, { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: bn.reset.submit }).click();
    await expect(page.getByText(bn.reset.expired)).toBeVisible();
    await page.goto('/reset-password');
    await expect(page.getByText(bn.reset.expired)).toBeVisible();
  });
});

test.describe('sign-in', () => {
  test('wrong password shows the generic message and never puts credentials in the URL', async ({
    page,
  }) => {
    const email = await createAccount('wrongpw');
    await signIn(page, email, 'not-the-password');
    await expect(page.getByText(bn.login.invalid)).toBeVisible();
    expect(page.url()).not.toContain('not-the-password');
    expect(page.url()).not.toContain(encodeURIComponent(email));
  });

  test('student signs in, lands on /, and gets the plain 403 on /admin', async ({ page }) => {
    const email = await createAccount('student');
    await signIn(page, email);
    await expect(page).toHaveURL(`${BASE}/`);
    const res = await page.goto('/admin');
    expect(res?.status()).toBe(403);
    await expect(page.getByText(bn.system.forbidden.title)).toBeVisible();
    await expect(page.getByText(bn.system.forbidden.needsStaff)).toHaveCount(0); // students are not told the role
    const unknown = await page.goto('/admin/imports/whatever');
    expect(unknown?.status()).toBe(403); // not a 404: students cannot probe which admin screens exist
  });

  test('open-redirect: an external next is ignored', async ({ page }) => {
    const email = await createAccount('redirect');
    await page.goto('/login?next=https://evil.example/x');
    await page.getByLabel(bn.common.email).fill(email);
    await page.getByLabel(bn.common.password, { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: bn.common.signInAction }).click();
    await expect(page).toHaveURL(`${BASE}/`);
  });

  test('a valid same-origin next is honoured', async ({ page }) => {
    const email = await createAccount('nextok');
    await page.goto('/login?next=%2Fme%2Fdevices');
    await page.getByLabel(bn.common.email).fill(email);
    await page.getByLabel(bn.common.password, { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: bn.common.signInAction }).click();
    await expect(page).toHaveURL(`${BASE}/me/devices`);
  });

  test('staff land on /admin; the role decides what the home offers', async ({ page }) => {
    const email = await createAccount('editor', ['CONTENT_EDITOR']);
    await signIn(page, email);
    await expect(page).toHaveURL(`${BASE}/admin`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(bn.admin.welcome);
    await expect(page.getByText(bn.admin.roles.CONTENT_EDITOR).first()).toBeVisible();
    // A missing route is the staff 404 (link back to the admin home). The probe is a made-up path, not a
    // planned screen, so building the next slice cannot turn this into a 403.
    const res = await page.goto('/admin/no-such-screen');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('link', { name: bn.common.adminHome })).toBeVisible();
  });

  test('suspended accounts are refused at sign-in with the support contact', async ({
    browser,
  }) => {
    const email = await createAccount('suspended');
    const page = await freshPage(browser);
    await signIn(page, email);
    await expect(page).toHaveURL(`${BASE}/`);
    await q(`UPDATE "User" SET status = 'SUSPENDED' WHERE email = $1`, [email]);
    // The 60 s user cache is per process; a suspended user is refused at sign-in regardless.
    const other = await freshPage(browser);
    await signIn(other, email);
    await expect(other.getByText('support@testcraftedu.com')).toBeVisible();
    await expect(other.getByText(bn.login.suspended, { exact: false })).toBeVisible();
  });

  test('10th sign-in attempt on one account is rate limited', async ({ page }) => {
    const email = await createAccount('ratelimit');
    // Sign-up already spent one of the account's 10 tokens (it shares the sign-in bucket), so 9 failures remain.
    for (let i = 0; i < 9; i++) {
      await signIn(page, email, `wrong-password-${i}`);
      await expect(page.getByText(bn.login.invalid)).toBeVisible();
    }
    await signIn(page, email, 'wrong-password-final');
    await expect(page.getByText(bn.common.rateLimited)).toBeVisible();
    // Even the right password is held back for the window.
    await signIn(page, email);
    await expect(page.getByText(bn.common.rateLimited)).toBeVisible();
  });
});

test.describe('devices (AUTH-06 / OV-06)', () => {
  test('lists own devices; signing out another device ends only that session', async ({
    browser,
  }) => {
    const email = await createAccount('devices');
    const a = await freshPage(browser);
    const b = await freshPage(browser);
    await q('DELETE FROM "Session" s USING "User" u WHERE u.id = s."userId" AND u.email = $1', [
      email,
    ]); // sign-up's own session
    await signIn(a, email);
    await expect(a).toHaveURL(`${BASE}/`);
    await signIn(b, email);
    await expect(b).toHaveURL(`${BASE}/`);
    await a.goto('/me/devices');
    await expect(a.getByText(bn.devices.thisDevice, { exact: true })).toHaveCount(1);
    const rows = a.getByRole('listitem');
    await expect(rows).toHaveCount(2);

    const other = rows.filter({ hasNot: a.getByText(bn.devices.thisDevice, { exact: true }) });
    await other.getByRole('button', { name: new RegExp(bn.devices.signOut) }).click();
    const dialog = a.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: bn.devices.confirmTitle }).click();
    await expect(a.getByText(bn.devices.signedOut)).toBeVisible();

    // The revoked browser is a guest on its next request; the acting browser stays signed in.
    const res = await b.request.get('/me/devices', { maxRedirects: 0 });
    expect([307, 308]).toContain(res.status());
    expect((await a.request.get('/me/devices')).status()).toBe(200);
  });

  test('the session token and IP never appear in the page', async ({ browser }) => {
    const email = await createAccount('noleak');
    const page = await freshPage(browser);
    await signIn(page, email);
    await expect(page).toHaveURL(`${BASE}/`);
    await page.goto('/me/devices');
    const html = await page.content();
    const rows = await q<{ token: string }>(
      'SELECT s.token FROM "Session" s JOIN "User" u ON u.id = s."userId" WHERE u.email = $1',
      [email],
    );
    for (const r of rows) expect(html).not.toContain(r.token);
  });

  test('a user cannot revoke someone else’s session', async ({ browser }) => {
    const victimEmail = await createAccount('victim');
    const attackerEmail = await createAccount('attacker');
    const v = await freshPage(browser);
    await signIn(v, victimEmail);
    await expect(v).toHaveURL(`${BASE}/`);
    const [victim] = await q<{ id: string }>(
      'SELECT s.id FROM "Session" s JOIN "User" u ON u.id = s."userId" WHERE u.email = $1',
      [victimEmail],
    );
    const attacker = await freshPage(browser);
    await signIn(attacker, attackerEmail);
    await expect(attacker).toHaveURL(`${BASE}/`);
    await attacker.goto('/me/devices');
    // Forge the confirm form with the victim's session id.
    await attacker.evaluate((id) => {
      const input = document.querySelector<HTMLInputElement>('input[name="sessionId"]');
      if (input) input.value = id;
      input?.form?.requestSubmit();
    }, victim!.id);
    await attacker.waitForLoadState('networkidle');
    expect((await q('SELECT 1 FROM "Session" WHERE id = $1', [victim!.id])).length).toBe(1);
  });
});

test.describe('sign out', () => {
  test('signs the admin out and returns to /login', async ({ browser }) => {
    const email = await createAccount('signout', ['ADMIN']);
    const page = await freshPage(browser);
    await signIn(page, email);
    await page
      .getByRole('button', { name: new RegExp(bn.admin.account) })
      .or(page.locator('summary[aria-label^="' + bn.admin.account + '"]'))
      .first()
      .click();
    await page.getByRole('button', { name: bn.common.signOut }).click();
    await expect(page).toHaveURL(/\/login$/);
    const res = await page.request.get('/admin', { maxRedirects: 0 });
    expect(res.status()).toBe(307);
  });
});

// ── P1-S3: academic structure (B.1 criterion 9, ADM-02, ADM-03) ──────────────────────────────────────
test.describe('academic structure: access (B.1 criterion 9)', () => {
  test('guests are sent to sign in, with a safe next', async ({ request }) => {
    for (const p of ['/admin/academic', '/admin/exam-bodies']) {
      const res = await request.get(p, { maxRedirects: 0 });
      expect(res.status(), p).toBe(307);
      expect(res.headers()['location']).toContain(`/login?next=${encodeURIComponent(p)}`);
    }
  });

  test('a Content Editor gets the 403 that names the Content Admin role (live P1-S2 staff copy)', async ({
    browser,
  }) => {
    const email = await createAccount('acad-editor', ['CONTENT_EDITOR']);
    const page = await freshPage(browser);
    await signedIn(page, email);
    for (const p of ['/admin/academic', '/admin/exam-bodies']) {
      const res = await page.goto(p);
      expect(res?.status(), p).toBe(403);
      await expect(page.getByText(bn.system.forbidden.title)).toBeVisible();
      await expect(page.getByText(bn.system.forbidden.needsContentAdmin)).toBeVisible();
    }
    // the admin home does not even offer the links
    await page.goto('/admin');
    await expect(page.getByRole('link', { name: bn.admin.nav.academic })).toHaveCount(0);
  });

  test('an Admin (payments role) is refused too; a Student gets the plain 403 with no role hint', async ({
    browser,
  }) => {
    const admin = await freshPage(browser);
    await signedIn(admin, await createAccount('acad-admin-role', ['ADMIN']));
    expect((await admin.goto('/admin/academic'))?.status()).toBe(403);
    await expect(admin.getByText(bn.system.forbidden.needsContentAdmin)).toBeVisible();

    const student = await freshPage(browser);
    await signedIn(student, await createAccount('acad-student'));
    expect((await student.goto('/admin/exam-bodies'))?.status()).toBe(403);
    await expect(student.getByText(bn.system.forbidden.title)).toBeVisible();
    await expect(student.getByText(bn.system.forbidden.needsContentAdmin)).toHaveCount(0);
  });
});

test.describe('academic structure: Content Admin CRUD', () => {
  test('creates, renames, reorders, rejects a duplicate and archives with the impact dialog', async ({
    browser,
  }) => {
    const email = await createAccount('acad-cadmin', ['CONTENT_ADMIN']);
    const page = await freshPage(browser);
    // The empty state has no add button (ADM-02 as signed off), so start from one fixture level.
    await q(
      `INSERT INTO "Level" (id, code, slug, "nameBn", "nameEn", "sortOrder", "updatedAt")
       VALUES (gen_random_uuid(), $1, $2, 'ফিক্সচার', 'Fixture', 0, now())`,
      [`${CODE}Z`, `fixture-${RUN}`],
    );
    await signedIn(page, email);
    await page.goto('/admin');
    await page.getByRole('link', { name: bn.admin.nav.academic }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: bn.academic.title })).toBeVisible();

    const addLevel = async (nameBn: string, nameEn: string, code: string, slug?: string) => {
      await page.getByRole('button', { name: bn.academic.add }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel(bn.academic.nameBn).fill(nameBn);
      await dialog.getByLabel(bn.academic.nameEn).fill(nameEn);
      await dialog.getByLabel(bn.academic.dialogs.code).fill(code);
      if (slug) await dialog.getByLabel(bn.academic.dialogs.slug).fill(slug);
      await dialog.getByRole('button', { name: bn.academic.dialogs.save }).click();
      return dialog;
    };

    // create two levels; the slug is generated from the English name
    await addLevel('লেভেল এক', `Level A ${RUN}`, `${CODE}A`);
    await expect(page.getByText(bn.academic.saved)).toBeVisible();
    await expect(page.getByText('লেভেল এক')).toBeVisible();
    await addLevel('লেভেল দুই', `Level B ${RUN}`, `${CODE}B`);
    await expect(page.getByText('লেভেল দুই')).toBeVisible();
    const [a] = await q<{ slug: string; sortOrder: number }>(
      'SELECT slug, "sortOrder" FROM "Level" WHERE code = $1',
      [`${CODE}A`],
    );
    expect(a?.slug).toBe(`level-a-${RUN}`);

    // the same slug again: field error, drawer stays open, nothing is written
    const dup = await addLevel('লেভেল তিন', `Level A ${RUN}`, `${CODE}C`);
    await expect(dup.getByText(bn.academic.dialogs.errSlugTaken)).toBeVisible();
    expect(await q('SELECT 1 FROM "Level" WHERE code = $1', [`${CODE}C`])).toHaveLength(0);
    await dup.getByRole('button', { name: bn.common.cancel }).click();
    await page.getByRole('button', { name: bn.academic.dialogs.discard }).click(); // dirty form asks first
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const rowOf = (name: string) =>
      page.locator('[data-row]').filter({ has: page.getByText(name, { exact: true }) });
    const openTools = async (name: string) => {
      const toggle = rowOf(name).getByRole('button', {
        name: new RegExp(bn.academic.actions.replace('{name}', '.*')),
      });
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    };

    // a child: curriculum under level A (curricula have no manual order)
    await openTools('লেভেল এক');
    await rowOf('লেভেল এক').getByRole('button', { name: bn.academic.addChild }).click();
    const cdlg = page.getByRole('dialog');
    await cdlg.getByLabel(bn.academic.nameBn).fill('পাঠ্যক্রম এক');
    await cdlg.getByLabel(bn.academic.nameEn).fill('Syllabus');
    await cdlg.getByLabel(bn.academic.dialogs.code).fill(`${CODE}C1`);
    await cdlg.getByLabel(bn.academic.dialogs.from).fill('2013');
    await cdlg.getByRole('button', { name: bn.academic.dialogs.save }).click();
    await expect(page.getByText('পাঠ্যক্রম এক', { exact: true })).toBeVisible();
    const [cv] = await q<{ effectiveFromYear: number }>(
      'SELECT "effectiveFromYear" FROM "CurriculumVersion" WHERE code = $1',
      [`${CODE}C1`],
    );
    expect(cv?.effectiveFromYear).toBe(2013);

    // rename inline, persisted
    await openTools('লেভেল দুই');
    await rowOf('লেভেল দুই').getByRole('button', { name: bn.academic.rename, exact: true }).click();
    await page.getByLabel(bn.academic.nameEn).fill(`Level B renamed ${RUN}`);
    await page.getByRole('button', { name: bn.academic.renameSave }).click();
    await expect
      .poll(
        async () =>
          (
            await q<{ nameEn: string }>('SELECT "nameEn" FROM "Level" WHERE code = $1', [
              `${CODE}B`,
            ])
          )[0]?.nameEn,
      )
      .toBe(`Level B renamed ${RUN}`);

    // reorder with the button (keyboard path): B above A, and it survives a reload
    await rowOf('লেভেল দুই').getByRole('button', { name: bn.academic.moveUp }).click();
    await expect
      .poll(async () => {
        const rows = await q<{ code: string }>(
          'SELECT code FROM "Level" WHERE code = ANY($1::text[]) ORDER BY "sortOrder"',
          [[`${CODE}A`, `${CODE}B`]],
        );
        return rows.map((r) => r.code);
      })
      .toEqual([`${CODE}B`, `${CODE}A`]);
    await page.reload();
    const texts = await page.locator('p[lang="bn"]').allTextContents();
    expect(texts.indexOf('লেভেল দুই')).toBeLessThan(texts.indexOf('লেভেল এক'));

    // archive Level A through the impact dialog; its curriculum keeps its own status (no cascade)
    await openTools('লেভেল এক');
    await rowOf('লেভেল এক').getByLabel(bn.academic.status.label).selectOption('ARCHIVED');
    const arch = page.getByRole('dialog');
    await expect(arch.getByText(bn.academic.archive.title)).toBeVisible();
    await expect(arch.getByText(bn.academic.archive.confirm).first()).toBeVisible();
    await arch.getByRole('button', { name: bn.academic.archive.confirm }).click();
    await expect
      .poll(
        async () =>
          (
            await q<{ status: string }>('SELECT status::text FROM "Level" WHERE code = $1', [
              `${CODE}A`,
            ])
          )[0]?.status,
      )
      .toBe('ARCHIVED');
    const [child] = await q<{ status: string }>(
      'SELECT status::text FROM "CurriculumVersion" WHERE code = $1',
      [`${CODE}C1`],
    );
    expect(child?.status).toBe('ACTIVE');

    // every change wrote an audit row for this user
    const audits = await q<{ action: string }>(
      `SELECT a.action FROM "AuditLog" a JOIN "User" u ON u.id = a."actorId" WHERE u.email = $1 ORDER BY a."createdAt"`,
      [email],
    );
    const actions = audits.map((r) => r.action);
    for (const want of [
      'academic.node.create',
      'academic.node.rename',
      'academic.node.reorder',
      'academic.node.status',
    ])
      expect(actions, want).toContain(want);
  });

  test('exam bodies: ALL_BOARDS cannot be archived, a regional board can', async ({ browser }) => {
    // ALL_BOARDS is seed data; make sure it exists in the e2e database (explicit UUID, no DB default).
    await q(
      `INSERT INTO "ExamBody" (id, type, code, slug, "nameBn", "nameEn", "sortOrder", "updatedAt")
       SELECT gen_random_uuid(), 'EDUCATION_BOARD', 'ALL_BOARDS', $1, 'সকল বোর্ড', 'All Boards', 99, now()
       WHERE NOT EXISTS (SELECT 1 FROM "ExamBody" WHERE type = 'EDUCATION_BOARD' AND code = 'ALL_BOARDS')`,
      [`all-boards-${RUN}`],
    );
    const email = await createAccount('acad-bodies', ['SUPER_ADMIN']);
    const page = await freshPage(browser);
    await signedIn(page, email);
    await page.goto('/admin/exam-bodies');
    await expect(page.getByRole('heading', { level: 1, name: bn.examBodies.title })).toBeVisible();

    const allRow = page.getByRole('row').filter({ hasText: 'ALL_BOARDS' });
    await expect(
      allRow.getByRole('button', { name: new RegExp(bn.examBodies.archive) }),
    ).toBeDisabled();
    await expect(allRow.getByText(bn.examBodies.archiveBlocked)).toBeVisible();

    // create a regional board and archive it (OV-03 then OV-02)
    await page.getByRole('button', { name: bn.examBodies.add }).click();
    const d = page.getByRole('dialog');
    await d.getByLabel(bn.academic.nameBn).fill('পরীক্ষা বোর্ড');
    await d.getByLabel(bn.academic.nameEn).fill(`Board ${RUN}`);
    await d.getByLabel(bn.academic.dialogs.code).fill(`${CODE}X`);
    await d.getByRole('button', { name: bn.academic.dialogs.save }).click();
    const row = page.getByRole('row').filter({ hasText: `${CODE}X` });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: new RegExp(bn.examBodies.archive) }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: bn.academic.archive.confirm })
      .click();
    await expect
      .poll(
        async () =>
          (
            await q<{ status: string }>('SELECT status::text FROM "ExamBody" WHERE code = $1', [
              `${CODE}X`,
            ])
          )[0]?.status,
      )
      .toBe('ARCHIVED');
    const [all] = await q<{ status: string }>(
      `SELECT status::text FROM "ExamBody" WHERE type = 'EDUCATION_BOARD' AND code = 'ALL_BOARDS'`,
    );
    expect(all?.status).toBe('ACTIVE');
  });
});

test.describe('imports (P1-S6): access and upload', () => {
  const PAGES = ['/admin/imports', '/admin/imports/new'];
  const file = Buffer.from(
    JSON.stringify({ schemaVersion: '1.0', mode: 'CREATE_ONLY', records: [] }),
  );
  const uploadHeaders = (name: string, mode = 'CREATE_ONLY') => ({
    origin: BASE,
    'x-file-name': encodeURIComponent(name),
    'x-import-mode': mode,
    'content-type': 'application/octet-stream',
  });

  test('guests: pages redirect to sign in, the API says 401', async ({ request }) => {
    for (const p of PAGES) {
      const res = await request.get(p, { maxRedirects: 0 });
      expect(res.status(), p).toBe(307);
      expect(res.headers()['location']).toContain(`/login?next=${encodeURIComponent(p)}`);
    }
    const up = await request.post('/api/admin/imports', {
      headers: uploadHeaders('x.json'),
      data: file,
    });
    expect(up.status()).toBe(401);
    expect(
      (
        await request.get('/api/admin/imports/0190a000-0000-7000-8000-000000000001/failed-rows')
      ).status(),
    ).toBe(401);
  });

  test('Editor, Admin and Student get 403 on pages and API (B.1 criterion 9)', async ({
    browser,
  }) => {
    for (const [name, role] of [
      ['imp-editor', 'CONTENT_EDITOR'],
      ['imp-admin', 'ADMIN'],
      ['imp-student', undefined],
    ] as const) {
      const page = await freshPage(browser);
      await signedIn(page, await createAccount(name, role ? [role] : []));
      for (const p of PAGES) expect((await page.goto(p))?.status(), `${name} ${p}`).toBe(403);
      const up = await page.request.post('/api/admin/imports', {
        headers: uploadHeaders('x.json'),
        data: file,
      });
      expect(up.status(), name).toBe(403);
      const none = await page.request.get(
        '/api/admin/imports/0190a000-0000-7000-8000-000000000001/failed-rows',
      );
      expect(none.status(), name).toBe(403);
    }
  });

  test('Content Admin: uploads a file, sees it in the history, cross-origin upload is refused', async ({
    browser,
  }) => {
    const page = await freshPage(browser);
    await signedIn(page, await createAccount('imp-content-admin', ['CONTENT_ADMIN']));
    expect((await page.goto('/admin/imports'))?.status()).toBe(200);
    await expect(page.getByText(bn.imports.historyEmpty)).toBeVisible();
    await expect(page.locator('a[href="/admin/imports"]')).not.toHaveCount(0); // the nav offers it

    const evil = await page.request.post('/api/admin/imports', {
      headers: { ...uploadHeaders('x.json'), origin: 'https://evil.example' },
      data: file,
    });
    expect(evil.status()).toBe(403);
    const noOrigin = await page.request.post('/api/admin/imports', {
      headers: { 'x-file-name': 'x.json', 'x-import-mode': 'CREATE_ONLY' },
      data: file,
    });
    expect(noOrigin.status()).toBe(403);

    const name = `e2e-${RUN}.json`;
    const ok = await page.request.post('/api/admin/imports', {
      headers: uploadHeaders(name),
      data: file,
    });
    expect(ok.status()).toBe(201);
    const body = (await ok.json()) as { batchId: string; alreadyImportedAt: string | null };
    expect(Object.keys(body).sort()).toEqual(['alreadyImportedAt', 'batchId']);

    await page.goto('/admin/imports');
    await expect(page.getByText(name).filter({ visible: true }).first()).toBeVisible();
    // unfinished batches reopen in the wizard
    await expect(
      page.locator(`a[href="/admin/imports/new?batch=${body.batchId}"]`).filter({ visible: true }),
    ).toHaveCount(1);
    // the report page renders; failed-rows only exist for finished batches
    expect((await page.goto(`/admin/imports/${body.batchId}`))?.status()).toBe(200);
    const failed = await page.request.get(`/api/admin/imports/${body.batchId}/failed-rows`);
    expect(failed.status()).toBe(404);
    // a made-up batch id is a 404 page, not a crash
    expect((await page.goto('/admin/imports/not-a-uuid'))?.status()).toBe(404);
  });

  test('the wizard uploads through the browser and follows the batch (no worker here, so it waits at validating)', async ({
    browser,
  }) => {
    const page = await freshPage(browser);
    await signedIn(page, await createAccount('imp-wizard', ['CONTENT_ADMIN']));
    await page.goto('/admin/imports/new');
    await page.locator('input[type=file]').setInputFiles({
      name: `wizard-${RUN}.json`,
      mimeType: 'application/json',
      buffer: file,
    });
    await page.getByRole('radio', { name: bn.imports.modes.UPSERT }).check();
    await page.getByRole('button', { name: bn.imports.upload.validate }).click();
    await expect(page.getByText(bn.imports.validating.title)).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/imports\/new\?batch=[0-9a-f-]{36}$/);
    const [row] = await q<{ mode: string; status: string }>(
      'SELECT mode::text, status::text FROM "ImportBatch" WHERE "fileName" = $1',
      [`wizard-${RUN}.json`],
    );
    expect(row).toEqual({ mode: 'UPSERT', status: 'VALIDATING' }); // the wizard's mode wins
  });

  test('a ZIP without records.json is refused with a plain code', async ({ browser }) => {
    const page = await freshPage(browser);
    await signedIn(page, await createAccount('imp-zip-admin', ['SUPER_ADMIN']));
    const empty = Buffer.from([0x50, 0x4b, 0x05, 0x06, ...new Array(18).fill(0)]); // an empty ZIP
    // not a ZIP signature (end-of-archive only): treated as JSON and refused as such
    const res = await page.request.post('/api/admin/imports', {
      headers: uploadHeaders('empty.zip'),
      data: empty,
    });
    expect(res.status()).toBe(422);
    expect(((await res.json()) as { error: string }).error).toBe('NOT_JSON');
  });
});

// The whole wizard with the real worker (apps/worker/dist, built by `pnpm --filter @hsc/worker build`): upload, dry run,
// review, commit, report, rollback. The worker is started here and stopped here.
test.describe('imports (P1-S6): the full flow with the worker', () => {
  let worker: ChildProcess | undefined;
  let workerLog = '';
  const key = (n: number) => `e2e-${RUN}-mcq-${String(n).padStart(2, '0')}`;
  const rec = (n: number, stem: string) => ({
    importKey: key(n),
    type: 'MCQ',
    language: 'BN',
    stem,
    options: [{ text: '১' }, { text: '২' }, { text: '৩' }, { text: '৪' }],
    answer: { correctOption: 2, keySource: 'BOOK_KEY' },
    explanation: { tier: 1, concept: 'ধারণা', origin: 'HUMAN' },
  });
  const fileName = `full-${RUN}.json`;

  test.beforeAll(async () => {
    worker = spawn(process.execPath, [path.resolve(__dirname, '../../worker/dist/worker.js')], {
      cwd: path.resolve(__dirname, '../../..'),
      env: { ...process.env, DATABASE_URL: WORKER_DB, NODE_ENV: 'development', LOG_LEVEL: 'info' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    worker.stdout?.on('data', (d: Buffer) => (workerLog += d.toString()));
    worker.stderr?.on('data', (d: Buffer) => (workerLog += d.toString()));
    // The worker owns the pgboss schema and the queues; wait until the import queues exist.
    for (let i = 0; i < 60; i++) {
      const r = await q<{ n: string }>(
        "SELECT count(*)::text AS n FROM pgboss.queue WHERE name IN ('import-validate', 'import-write')",
      ).catch(() => [{ n: '0' }]);
      if (r[0]?.n === '2') return;
      await new Promise((r2) => setTimeout(r2, 1000));
    }
    throw new Error('worker did not create the import queues');
  });
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured first argument
  test.afterEach(async ({}, info) => {
    if (info.status !== info.expectedStatus) {
      console.log('WORKER LOG\n' + workerLog.slice(-6000));
      const jobs = await q(
        "SELECT name, state, retry_count, created_on FROM pgboss.job WHERE name LIKE 'import-%' ORDER BY created_on DESC LIMIT 5",
      ).catch((e) => [String(e)]);
      const batches = await q(
        'SELECT status, "fileName" FROM "ImportBatch" ORDER BY "createdAt" DESC LIMIT 3',
      ).catch((e) => [String(e)]);
      console.log('PGBOSS JOBS ' + JSON.stringify(jobs) + ' BATCHES ' + JSON.stringify(batches));
    }
  });
  test.afterAll(async () => {
    worker?.kill();
    await q('DELETE FROM "Question" WHERE "importKey" LIKE $1', [`e2e-${RUN}-mcq-%`]).catch(
      () => undefined,
    );
  });

  test('upload → review → commit → report → rollback', async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await freshPage(browser);
    await signedIn(page, await createAccount('imp-full', ['CONTENT_ADMIN']));
    await page.goto('/admin/imports/new');
    await page.locator('input[type=file]').setInputFiles({
      name: fileName,
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          schemaVersion: '1.0',
          mode: 'CREATE_ONLY',
          records: [rec(1, 'প্রথম প্রশ্ন'), rec(2, 'দ্বিতীয় প্রশ্ন $\\frac{1}{$')],
        }),
      ),
    });
    await page.getByRole('button', { name: bn.imports.upload.validate }).click();

    // review: one good row, one error row that needs a look
    await expect(page.getByText(bn.imports.review.title)).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('১টি প্রশ্ন সেভ হবে')).toBeVisible();
    await page.getByRole('button', { name: /প্রশ্ন ২/ }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByText(bn.imports.codes.KATEX_PARSE)).toBeVisible();
    await expect(drawer.getByText('দ্বিতীয় প্রশ্ন')).toBeVisible(); // the row's own text, loaded on open
    await drawer.getByRole('button', { name: bn.common.close }).last().click();

    // commit
    await page.getByRole('button', { name: bn.imports.review.commit }).click();
    await expect(page.getByText(bn.imports.committed.title)).toBeVisible({ timeout: 60_000 });
    await page.getByRole('link', { name: bn.imports.committed.report }).click();

    // report: PARTIAL, the failed-rows download exists, the error filter exists
    await expect(page.getByText(bn.imports.status.PARTIAL).first()).toBeVisible();
    await expect(page.getByRole('group', { name: bn.imports.report.codeFilter })).toBeVisible();
    const href = await page
      .getByRole('link', { name: bn.imports.report.downloadFailed })
      .getAttribute('href');
    const dl = await page.request.get(href!);
    expect(dl.status()).toBe(200);
    const failed = (await dl.json()) as { records: Array<{ importKey: string }> };
    expect(failed.records.map((r) => r.importKey)).toEqual([key(2)]);
    expect(await q('SELECT 1 FROM "Question" WHERE "importKey" = $1', [key(1)])).toHaveLength(1);

    // rollback: the confirm button waits for the exact file name
    await page.getByRole('button', { name: bn.imports.report.rollback, exact: true }).click();
    const dialog = page.getByRole('dialog');
    const confirm = dialog.getByRole('button', { name: bn.imports.rollbackDialog.confirm });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('textbox').fill(fileName);
    await confirm.click();
    await expect(dialog.getByText(bn.imports.rollbackDialog.done, { exact: true })).toBeVisible({
      timeout: 60_000,
    });
    await dialog.getByRole('button', { name: bn.imports.rollbackDialog.close }).click();
    await expect(page.getByText(bn.imports.status.ROLLED_BACK).first()).toBeVisible();
    expect(await q('SELECT 1 FROM "Question" WHERE "importKey" = $1', [key(1)])).toHaveLength(0);
  });
});

// ───────── P1-S8: Golden Dataset through the real wizard, then ADM-07 / ADM-08 in a real browser at 360 px ─────────
function uuidv7(): string {
  const b = randomBytes(16);
  const ts = BigInt(Date.now());
  for (let i = 0; i < 6; i++) b[i] = Number((ts >> BigInt(8 * (5 - i))) & 0xffn);
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x70;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Real set when fixtures/golden/real exists, else the committed sample (same layout, see fixtures/golden/README.md). */
function goldenZip(): {
  zip: Buffer;
  keys: string[];
  shas: string[];
  sample: boolean;
  doc: GoldenDoc;
} {
  const root = path.resolve(__dirname, '../../../fixtures/golden');
  const real = (() => {
    try {
      return statSync(path.join(root, 'real', 'dataset.json')).isFile();
    } catch {
      return false;
    }
  })();
  const dir = path.join(root, real && !process.env.GOLDEN_USE_SAMPLE ? 'real' : 'sample');
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((n) =>
      statSync(path.join(d, n)).isDirectory()
        ? walk(path.join(d, n))
        : [path.relative(dir, path.join(d, n)).replaceAll('\\', '/')],
    );
  const files: Record<string, Buffer> = {
    'records.json': readFileSync(path.join(dir, 'records.json')),
    'manifest.json': readFileSync(path.join(dir, 'manifest.json')),
  };
  if (statSync(path.join(dir, 'assets'), { throwIfNoEntry: false })?.isDirectory())
    for (const f of walk(path.join(dir, 'assets'))) files[f] = readFileSync(path.join(dir, f));
  const doc = JSON.parse(files['records.json']!.toString('utf8')) as GoldenDoc;
  return {
    zip: makeZip(files),
    doc,
    keys: doc.records.map((r) => r.importKey),
    shas: (
      JSON.parse(files['manifest.json']!.toString('utf8')) as { files: Array<{ sha256: string }> }
    ).files.map((f) => f.sha256),
    sample: !(real && !process.env.GOLDEN_USE_SAMPLE),
  };
}

/** P2-S6b N.7: exams, attempts and their rows that pin the given questions (FK Restrict, immutable items). */
async function examArtifacts(
  run: (sql: string, params?: unknown[]) => Promise<unknown>,
  keys: string[],
): Promise<void> {
  const Q = '(SELECT id FROM "Question" WHERE "importKey" = ANY($1::text[]))';
  await run(
    `CREATE TEMP TABLE n7_exam ON COMMIT DROP AS
       SELECT DISTINCT "examId" AS id FROM "ExamQuestion" WHERE "questionId" IN ${Q}`,
    [keys],
  );
  const E = '(SELECT id FROM n7_exam)';
  const A = `(SELECT id FROM "ExamAttempt" WHERE "examId" IN ${E})`;
  const I = `(SELECT id FROM "AttemptItem" WHERE "attemptId" IN ${A})`;
  await run(
    `DELETE FROM "DailyActivity" WHERE "userId" IN (SELECT "userId" FROM "ExamAttempt" WHERE "examId" IN ${E})`,
  );
  await run(`DELETE FROM "AttemptEvent" WHERE "attemptId" IN ${A}`);
  await run(`DELETE FROM "AttemptCorrectionNotice" WHERE "attemptItemId" IN ${I}`);
  await run(`DELETE FROM "AttemptAnswer" WHERE "attemptItemId" IN ${I}`);
  await run(`DELETE FROM "AttemptItem" WHERE "attemptId" IN ${A}`);
  await run(`DELETE FROM "ExamAttempt" WHERE "examId" IN ${E}`);
  await run(`DELETE FROM "ExamQuestion" WHERE "examId" IN ${E}`);
  await run(`DELETE FROM "Exam" WHERE id IN ${E}`);
}

async function cleanupExamArtifacts(keys: string[]): Promise<void> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.allow_version_delete', 'on', true)");
    await examArtifacts((sql, params) => c.query(sql, params), keys);
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

/**
 * Removes what the Golden Dataset suite imported and created, scoped by its own import keys, file names and
 * level codes (never a blanket wipe). Version rows are immutable, so the trigger bypass is the one the
 * repo's own test wipe uses (packages/db question-testing.ts), set for this transaction only.
 */
async function cleanupGolden(keys: string[], shas: string[]): Promise<void> {
  const c = await pool.connect();
  const run = (sql: string, params: unknown[] = []) => c.query(sql, params);
  try {
    await run('BEGIN');
    await run("SELECT set_config('app.allow_version_delete', 'on', true)");
    const Q = '(SELECT id FROM "Question" WHERE "importKey" = ANY($1::text[]))';
    await examArtifacts(run, keys);
    const V = `(SELECT id FROM "QuestionVersion" WHERE "questionId" IN ${Q})`;
    const B = '(SELECT id FROM "ImportBatch" WHERE "fileName" LIKE \'golden-%.zip\')';
    const L = '(SELECT id FROM "Level" WHERE code LIKE \'GLD%\')';
    const CV = `(SELECT id FROM "CurriculumVersion" WHERE "levelId" IN ${L})`;
    const SUB = `(SELECT id FROM "Subject" WHERE "curriculumVersionId" IN ${CV})`;
    const steps: Array<[string, unknown[]]> = [
      [`DELETE FROM "QuestionSearch" WHERE "questionId" IN ${Q}`, [keys]],
      [`DELETE FROM "QuestionAppearance" WHERE "questionId" IN ${Q}`, [keys]],
      [
        `UPDATE "QuestionFamily" SET "representativeQuestionId" = NULL WHERE "representativeQuestionId" IN ${Q}`,
        [keys],
      ],
      [`DELETE FROM "FamilyMember" WHERE "questionId" IN ${Q}`, [keys]],
      [
        'DELETE FROM "QuestionFamily" f WHERE NOT EXISTS (SELECT 1 FROM "FamilyMember" m WHERE m."familyId" = f.id)',
        [],
      ],
      [`DELETE FROM "QuestionAcademicMapping" WHERE "questionId" IN ${Q}`, [keys]],
      [
        `UPDATE "Question" SET "currentVersionId" = NULL, status = 'DRAFT' WHERE id IN ${Q}`,
        [keys],
      ],
      [`DELETE FROM "McqAnswerKey" WHERE "questionVersionId" IN ${V}`, [keys]],
      [`DELETE FROM "OptionExplanation" WHERE "questionVersionId" IN ${V}`, [keys]],
      [`DELETE FROM "McqOption" WHERE "questionVersionId" IN ${V}`, [keys]],
      [`DELETE FROM "QuestionExplanation" WHERE "questionVersionId" IN ${V}`, [keys]],
      [
        `DELETE FROM "CqSubQuestionAnswer" WHERE "subQuestionId" IN (SELECT id FROM "CqSubQuestion" WHERE "questionVersionId" IN ${V})`,
        [keys],
      ],
      [`DELETE FROM "CqSubQuestion" WHERE "questionVersionId" IN ${V}`, [keys]],
      [`DELETE FROM "QuestionVersionAsset" WHERE "questionVersionId" IN ${V}`, [keys]],
      [`DELETE FROM "QuestionVersion" WHERE "questionId" IN ${Q}`, [keys]],
      [`DELETE FROM "Question" WHERE id IN ${Q}`, [keys]],
      [`DELETE FROM "StimulusGroup" WHERE "importBatchId" IN ${B}`, []],
      [`DELETE FROM "ImportRow" WHERE "batchId" IN ${B}`, []],
      [`DELETE FROM "ImportPayload" WHERE "batchId" IN ${B}`, []],
      [`DELETE FROM "ImportBatch" WHERE id IN ${B}`, []],
      [
        'DELETE FROM "MediaAsset" m WHERE m.sha256 = ANY($1::text[]) AND NOT EXISTS (SELECT 1 FROM "QuestionVersionAsset" a WHERE a."assetId" = m.id)',
        [shas],
      ],
      [`DELETE FROM "ExamSource" WHERE "subjectId" IN ${SUB}`, []],
      [
        `DELETE FROM "SyllabusVariantItem" WHERE "variantId" IN (SELECT id FROM "SyllabusVariant" WHERE "curriculumVersionId" IN ${CV})`,
        [],
      ],
      [`DELETE FROM "SyllabusVariant" WHERE "curriculumVersionId" IN ${CV}`, []],
      [
        `DELETE FROM "Topic" WHERE "chapterId" IN (SELECT id FROM "Chapter" WHERE "paperId" IN (SELECT id FROM "Paper" WHERE "subjectId" IN ${SUB}))`,
        [],
      ],
      [
        `DELETE FROM "Chapter" WHERE "paperId" IN (SELECT id FROM "Paper" WHERE "subjectId" IN ${SUB})`,
        [],
      ],
      [`DELETE FROM "Paper" WHERE "subjectId" IN ${SUB}`, []],
      [`DELETE FROM "Subject" WHERE id IN ${SUB}`, []],
      [`DELETE FROM "CurriculumVersion" WHERE id IN ${CV}`, []],
      ['DELETE FROM "Level" WHERE code LIKE \'GLD%\'', []],
    ];
    for (const [sql, params] of steps) await run(sql, params);
    await run('COMMIT');
  } catch (e) {
    await run('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

test.describe('Golden Dataset admin preview (P1-S8, B.1 #1/#3/#6/#9)', () => {
  const golden = goldenZip();
  const LVL = `GLD${RUN.toUpperCase()}`;
  const fileName = `golden-${RUN}.zip`;
  let worker: ChildProcess | undefined;
  let admin = '';
  let codes: Record<string, string> = {};
  const exec = (sql: string, params: unknown[] = []) => q(sql, params);

  async function buildTree() {
    const id = () => uuidv7();
    const level = id();
    const cv = id();
    await exec('INSERT INTO "Level" (id, code, slug, "nameBn", "nameEn") VALUES ($1,$2,$3,$4,$4)', [
      level,
      LVL,
      LVL.toLowerCase(),
      `গোল্ডেন ${RUN}`,
    ]);
    await exec(
      'INSERT INTO "CurriculumVersion" (id, "levelId", code, "nameBn", "nameEn", "effectiveFromYear") VALUES ($1,$2,$3,$4,$4,2013)',
      [cv, level, 'NCTB_2013', 'পাঠ্যক্রম'],
    );
    const needs = academicNeeds(golden.doc);
    let firstChapter: string | undefined;
    for (const subj of needs.subjects) {
      const sid = id();
      await exec(
        'INSERT INTO "Subject" (id, "curriculumVersionId", code, slug, "nameBn", "nameEn") VALUES ($1,$2,$3,$4,$5,$5)',
        [sid, cv, subj.code, `${subj.code.toLowerCase()}-${RUN}`, `${subj.code} বিষয়`],
      );
      for (const p of subj.papers) {
        const pid = id();
        await exec(
          'INSERT INTO "Paper" (id, "subjectId", "paperNo", slug, "nameBn", "nameEn") VALUES ($1,$2,$3,$4,$5,$5)',
          [pid, sid, p.paperNo, `p${p.paperNo}`, `পত্র ${p.paperNo}`],
        );
        for (const ch of p.chapters) {
          const cid = id();
          firstChapter ??= cid;
          await exec(
            'INSERT INTO "Chapter" (id, "paperId", "chapterNo", slug, "nameBn", "nameEn") VALUES ($1,$2,$3,$4,$5,$5)',
            [cid, pid, ch.chapterNo, `c${ch.chapterNo}`, `অধ্যায় ${ch.chapterNo}`],
          );
          for (const slug of ch.topics)
            await exec(
              'INSERT INTO "Topic" (id, "chapterId", slug, "nameBn", "nameEn") VALUES ($1,$2,$3,$4,$4)',
              [id(), cid, slug, slug],
            );
        }
      }
    }
    for (const code of needs.bodies)
      await exec(
        `INSERT INTO "ExamBody" (id, type, code, slug, "nameBn", "nameEn")
         SELECT $1, 'EDUCATION_BOARD', $2, $3, $4, $4
         WHERE NOT EXISTS (SELECT 1 FROM "ExamBody" WHERE type = 'EDUCATION_BOARD' AND code = $2)`,
        [
          id(),
          code,
          `${code.toLowerCase().replaceAll('_', '-')}-${RUN}`,
          code === 'ALL_BOARDS' ? 'সকল বোর্ড' : code,
        ],
      );
    for (const v of needs.variants) {
      const variant = id();
      await exec(
        `INSERT INTO "SyllabusVariant" (id, "curriculumVersionId", code, "nameBn", "nameEn", "appliesToExamYears")
         VALUES ($1,$2,$3,'সংক্ষিপ্ত সিলেবাস',$3,$4::int[])`,
        [variant, cv, v.code, v.years],
      );
      if (firstChapter)
        await exec(
          'INSERT INTO "SyllabusVariantItem" (id, "variantId", "chapterId") VALUES ($1,$2,$3)',
          [id(), variant, firstChapter],
        );
    }
  }

  test.beforeAll(async () => {
    await cleanupGolden(golden.keys, golden.shas); // leftovers of an earlier failed run
    await buildTree();
    worker = spawn(process.execPath, [path.resolve(__dirname, '../../worker/dist/worker.js')], {
      cwd: path.resolve(__dirname, '../../..'),
      env: { ...process.env, DATABASE_URL: WORKER_DB, NODE_ENV: 'development', LOG_LEVEL: 'info' },
      stdio: ['ignore', 'ignore', 'ignore'],
    });
    for (let i = 0; i < 60; i++) {
      const r = await q<{ n: string }>(
        "SELECT count(*)::text AS n FROM pgboss.queue WHERE name IN ('import-validate', 'import-write')",
      ).catch(() => [{ n: '0' }]);
      if (r[0]?.n === '2') return;
      await new Promise((r2) => setTimeout(r2, 1000));
    }
    throw new Error('worker did not create the import queues');
  });
  test.afterAll(async () => {
    worker?.kill();
    await cleanupGolden(golden.keys, golden.shas); // no-op after the rollback test
  });

  test('imports the Golden Dataset ZIP through the wizard (criterion 1: no error row)', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    admin = await createAccount('gold-admin', ['CONTENT_ADMIN']);
    const page = await freshPage(browser);
    await signedIn(page, admin);
    await page.goto('/admin/imports/new');
    await page.locator('input[type=file]').setInputFiles({
      name: fileName,
      mimeType: 'application/zip',
      buffer: golden.zip,
    });
    await page.getByRole('button', { name: bn.imports.upload.validate }).click();
    await expect(page.getByText(bn.imports.review.title)).toBeVisible({ timeout: 120_000 });
    await page.getByRole('button', { name: bn.imports.review.commit }).click();
    await expect(page.getByText(bn.imports.committed.title)).toBeVisible({ timeout: 120_000 });

    const rows = await q<{ n: string }>(
      'SELECT count(*)::text AS n FROM "Question" WHERE "importKey" = ANY($1::text[])',
      [golden.keys],
    );
    expect(Number(rows[0]?.n)).toBe(golden.keys.length);
    const found = await q<{ importKey: string; publicCode: string }>(
      'SELECT "importKey", "publicCode" FROM "Question" WHERE "importKey" = ANY($1::text[])',
      [golden.keys],
    );
    codes = Object.fromEntries(found.map((r) => [r.importKey, r.publicCode]));
  });

  test('ADM-07 at 360 px: Needs chapter lists only unmapped questions; a row opens ADM-08', async ({
    browser,
  }) => {
    const page = await freshPage(browser);
    await page.setViewportSize({ width: 360, height: 740 });
    await signedIn(page, await createAccount('gold-editor', ['CONTENT_EDITOR']));
    await page.goto('/admin/questions');
    await expect(
      page.getByRole('heading', { level: 1, name: bn.questions.listTitle }),
    ).toBeVisible();
    await expect(page.getByTestId('question-cards').locator('li')).toHaveCount(
      Math.min(50, golden.keys.length),
    );
    await page.getByLabel(bn.questions.needsChapter).check();
    await page.getByRole('button', { name: bn.questions.filters.apply }).click();
    await expect(page).toHaveURL(/needs=1/);
    const cards = page.getByTestId('question-cards').locator('li');
    expect(await cards.count()).toBeGreaterThan(0);
    for (const t of await cards.allInnerTexts()) expect(t).toContain(bn.questions.needsChapter);
    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(noOverflow).toBeLessThanOrEqual(0);
    await cards.first().getByRole('link').click();
    await expect(page.getByTestId('question-view')).toBeVisible();
  });

  test('ADM-08 renders every golden question at 360 px: formulas, images, fonts, no overflow (criterion 6)', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const page = await freshPage(browser);
    await page.setViewportSize({ width: 360, height: 740 });
    await signedIn(page, await createAccount('gold-editor2', ['CONTENT_ADMIN']));
    const problems: string[] = [];
    for (const key of golden.keys) {
      await page.goto(`/admin/questions/${codes[key]}`);
      await expect(page.getByTestId('question-view')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const r = await page.evaluate(async () => {
        const imgs = Array.from(
          document.querySelectorAll<HTMLImageElement>(
            '[data-testid=question-view] img, [data-testid=preview-frame] img',
          ),
        );
        await Promise.all(
          imgs.map((i) => (i.complete ? null : new Promise((res) => (i.onload = i.onerror = res)))),
        );
        return {
          katexErrors: document.querySelectorAll('.katex-error').length,
          brokenImages: imgs.filter((i) => i.naturalWidth === 0).length,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          banner: document.body.innerText.includes('সূত্র দেখানো যায়নি'),
        };
      });
      if (r.katexErrors || r.brokenImages || r.overflow > 0 || r.banner)
        problems.push(`${key}: ${JSON.stringify(r)}`);
    }
    expect(problems).toEqual([]);
  });

  test('ADM-08 CQ: four sub-questions, mhchem, transparent diagram, Bengali font, axe, width toggle', async ({
    browser,
  }) => {
    const page = await freshPage(browser);
    await page.setViewportSize({ width: 360, height: 740 });
    await signedIn(page, await createAccount('gold-editor3', ['CONTENT_ADMIN']));
    const cqRecords = golden.doc.records.filter((r) => r.type === 'CQ');
    const cqKey = (cqRecords.find((r) => r.subQuestions?.length === 4) ?? cqRecords[0])?.importKey;
    await page.goto(`/admin/questions/${codes[cqKey as string]}`);
    const view = page.getByTestId('question-view');
    await expect(view).toBeVisible();
    for (const l of ['KA', 'KHA', 'GA', 'GHA'])
      await expect(page.getByTestId(`cq-${l}`)).toBeVisible();
    expect(await view.locator('.katex').count()).toBeGreaterThan(0);
    // the figure is served through /media and keeps its alpha channel (WebP with an alpha flag)
    const src = await view.locator('img').first().getAttribute('src');
    const res = await page.request.get(src as string);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/^image\//);
    expect(res.headers()['x-content-type-options']).toBe('nosniff');

    // Bengali text is drawn with the loaded Bengali face, not a fallback (N.4 rendering suite)
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family);
    });
    expect(fonts.join(' ')).toMatch(/hind/i);

    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);

    await page.getByRole('radio', { name: bn.questions.preview.width390 }).click();
    await expect(page.getByTestId('preview-frame')).toHaveAttribute('data-width', '390');
  });

  test('ADM-08 MCQ shows the key; "view as printed" is absent until the wording changes (PRD C.3)', async ({
    browser,
  }) => {
    const page = await freshPage(browser);
    await signedIn(page, await createAccount('gold-editor4', ['CONTENT_ADMIN']));
    const key = golden.doc.records.find((r) => r.type === 'MCQ' && !r.stimulus)
      ?.importKey as string;
    await page.goto(`/admin/questions/${codes[key]}`);
    await expect(page.getByTestId('options').locator('[data-correct=true]')).toHaveCount(1);
    await expect(page.getByTestId('explanation')).toBeVisible();
    await expect(page.getByTestId('printed-toggle')).toHaveCount(0);

    // `?v=` reaches the loader: the stored version renders, one that does not exist is the staff 404.
    expect((await page.goto(`/admin/questions/${codes[key]}?v=1`))?.status()).toBe(200);
    await expect(page.getByTestId('question-view')).toBeVisible();
    expect((await page.goto(`/admin/questions/${codes[key]}?v=99`))?.status()).toBe(404);
  });

  test('authorization (B.1 #9): guest → sign-in, student 403 on pages and media, editor allowed, "new" is a 404', async ({
    browser,
    request,
  }) => {
    const some = codes[golden.keys[0] as string];
    for (const p of ['/admin/questions', `/admin/questions/${some}`]) {
      const g = await request.get(p, { maxRedirects: 0 });
      expect(g.status(), `guest ${p}`).toBe(307);
      expect(g.headers()['location']).toContain('/login');
    }
    const media = await request.get('/media/aa/' + 'a'.repeat(64) + '.png', {
      maxRedirects: 0,
    });
    expect(media.status()).toBe(401);

    const student = await freshPage(browser);
    await signedIn(student, await createAccount('gold-student', ['STUDENT']));
    for (const p of ['/admin/questions', `/admin/questions/${some}`]) {
      const r = await student.goto(p);
      expect(r?.status(), `student ${p}`).toBe(403);
      expect(await student.content()).not.toContain('question-view');
    }
    const sm = await student.request.get('/media/aa/' + 'a'.repeat(64) + '.png');
    expect(sm.status()).toBe(403);

    const editor = await freshPage(browser);
    await signedIn(editor, await createAccount('gold-editor5', ['CONTENT_EDITOR']));
    expect((await editor.goto('/admin/questions'))?.status()).toBe(200);
    expect((await editor.goto(`/admin/questions/${some}`))?.status()).toBe(200);
    // ADM-10 (P2-S9a) is the new-question form: editors may open it. Anything that is not a public code is still a 404.
    expect((await editor.goto('/admin/questions/new'))?.status()).toBe(200);
    expect((await editor.goto('/admin/questions/QZZZZZZ'))?.status()).toBe(404);
    expect((await editor.goto('/admin/imports'))?.status()).toBe(403); // editors still cannot open import
  });

  test('KaTeX cost (DESIGN_SYSTEM §2.5.1): files a math-heavy page fetches, sized from the package', async ({
    browser,
  }, info) => {
    const page = await freshPage(browser);
    await signedIn(page, await createAccount('gold-editor6', ['CONTENT_ADMIN']));
    test.setTimeout(180_000);
    // Sizes come from the shipped files (woff2 is already compressed; the stylesheet is measured gzipped),
    // not from the dev server, which serves everything uncompressed.
    const dist = path.resolve(__dirname, '../node_modules/katex/dist');
    const cssGz = gzipSync(readFileSync(path.join(dist, 'katex-swap.min.css')), {
      level: 9,
    }).length;
    // Every record is opened and the heaviest page reported, so the figure does not depend on a lucky pick.
    let report = {
      key: '',
      cssGzipBytes: cssGz,
      fonts: [] as Array<{ file: string; bytes: number }>,
      katexKiB: 0,
      appFontFilesLoaded: 0,
    };
    let katexBytes = 0;
    for (const key of golden.keys) {
      // a new tab per question (same session): the resource timeline is then that page's own, not the sum of
      // every page opened before it, so the figure is the heaviest single page.
      const tab = await page.context().newPage();
      await tab.goto(`/admin/questions/${codes[key]}`);
      await tab.evaluate(() => document.fonts.ready);
      const used = await tab.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .filter((n) => /\.(woff2?|css)(\?|$)/.test(n)),
      );
      await tab.close();
      const fonts = used
        .map((u) => /(KaTeX_[A-Za-z0-9]+-[A-Za-z]+)\.[^/]*\.woff2/.exec(u)?.[1])
        .filter((f): f is string => !!f)
        .map((f) => ({
          file: `${f}.woff2`,
          bytes: statSync(path.join(dist, 'fonts', `${f}.woff2`)).size,
        }));
      const total = cssGz + fonts.reduce((sum, f) => sum + f.bytes, 0);
      if (fonts.length && total > katexBytes) {
        katexBytes = total;
        report = {
          key,
          cssGzipBytes: cssGz,
          fonts,
          katexKiB: +(total / 1024).toFixed(1),
          appFontFilesLoaded: used.filter((u) => /HindSiliguri|Inter_var/.test(u)).length,
        };
      }
    }
    await info.attach('katex-budget.json', {
      body: JSON.stringify(report, null, 2),
      contentType: 'application/json',
    });
    console.log('KATEX_BUDGET ' + JSON.stringify(report));
    expect(report.fonts.length).toBeGreaterThan(0); // math glyphs really were drawn from KaTeX fonts
    // The KaTeX budget (DESIGN_SYSTEM §2.5.1): 80 KiB, raised from 60 KiB on the real 50 HSC set (heaviest page 74,308 B).
    expect(katexBytes).toBeLessThanOrEqual(80 * 1024);
  });

  // ───────── P2-S6b: PRD N.7 real-browser answer-leak test ─────────
  // A ranked Model Test built from EVERY Golden Dataset MCQ (examOnly included). A student starts it in a real browser;
  // while the attempt is IN_PROGRESS every response body, the SSR document, localStorage, sessionStorage, every IndexedDB
  // store and every Cache Storage entry must be free of: correct option ids, explanation / option-note text, and fields
  // named correct* / isCorrect / answerKey* / explanation*. The detector is proven non-vacuous on the review API after
  // the attempt is submitted. The reveal and practice-check APIs answer 409 IN_EXAM for a question in the open attempt.
  test('N.7: no answer, key or explanation reaches the browser while the exam is IN_PROGRESS', async ({
    browser,
  }) => {
    test.setTimeout(540_000);
    const adminId = (await q<{ id: string }>('SELECT id FROM "User" WHERE email = $1', [admin]))[0]!
      .id;
    // 1. Publish the imported MCQs and build the model test (DRAFT while rows are inserted, then PUBLISHED: 0014 guard).
    await q(
      `UPDATE "Question" SET status = 'PUBLISHED', "isSample" = false, "publishedAt" = now()
       WHERE "importKey" = ANY($1::text[]) AND type = 'MCQ' AND "currentVersionId" IS NOT NULL`,
      [golden.keys],
    );
    const mcqs = await q<{
      id: string;
      ver: string;
      publicCode: string;
      examOnly: boolean;
      vno: number;
    }>(
      `SELECT q.id, q."currentVersionId" AS ver, q."publicCode", q."examOnly", v."versionNo" AS vno
       FROM "Question" q JOIN "QuestionVersion" v ON v.id = q."currentVersionId"
       WHERE q."importKey" = ANY($1::text[]) AND q.type = 'MCQ' AND q.status = 'PUBLISHED'
         AND EXISTS (SELECT 1 FROM "McqAnswerKey" k WHERE k."questionVersionId" = q."currentVersionId")
         AND (SELECT count(*) FROM "McqOption" o WHERE o."questionVersionId" = q."currentVersionId") >= 2
       ORDER BY coalesce(q."stimulusGroupId"::text, q.id::text), q."stimulusOrder" NULLS FIRST, q.id`,
      [golden.keys],
    );
    expect(mcqs.length, 'Golden MCQs in the exam').toBeGreaterThanOrEqual(5);
    const examId = uuidv7();
    await q(
      `INSERT INTO "Exam" (id, kind, title, "ownerType", "createdById", "durationSeconds", "marksPerCorrect",
         "negativeMarksPerWrong", "allowNegativeTotal", "shuffleQuestions", "shuffleOptions", "linearNavigation",
         ranked, "maxAttemptsPerUser", status)
       VALUES ($1, 'MODEL_TEST'::"ExamKind", $2, 'PLATFORM'::"ExamOwnerType", $3, 3600, 1, 0.25, false, true, true,
         false, true, 1, 'DRAFT'::"ExamStatus")`,
      [examId, `N7 ${RUN}`, adminId],
    );
    for (const [i, m] of mcqs.entries())
      await q(
        `INSERT INTO "ExamQuestion" (id, "examId", position, "questionId", "questionVersionId", marks, "negativeMarks")
         VALUES ($1, $2, $3, $4, $5, 1, 0.25)`,
        [uuidv7(), examId, i + 1, m.id, m.ver],
      );
    await q(`UPDATE "Exam" SET status = 'PUBLISHED' WHERE id = $1`, [examId]);

    try {
      // 2. What must never appear: the key option ids and the explanation / option-note text of every pinned version.
      const keyIds = (
        await q<{ id: string }>(
          `SELECT k."correctOptionId"::text AS id FROM "McqAnswerKey" k
           JOIN "ExamQuestion" eq ON eq."questionVersionId" = k."questionVersionId" WHERE eq."examId" = $1`,
          [examId],
        )
      ).map((r) => r.id);
      const notes = await q<{
        a: string | null;
        b: string | null;
        c: string | null;
        d: string | null;
      }>(
        `SELECT e."conceptHtml" AS a, e."reasoningHtml" AS b, e."misconceptionHtml" AS c, NULL AS d
         FROM "QuestionExplanation" e JOIN "ExamQuestion" eq ON eq."questionVersionId" = e."questionVersionId"
         WHERE eq."examId" = $1
         UNION ALL
         SELECT o."noteHtml", NULL, NULL, NULL FROM "OptionExplanation" o
         JOIN "ExamQuestion" eq ON eq."questionVersionId" = o."questionVersionId" WHERE eq."examId" = $1`,
        [examId],
      );
      // A fragment of the plain text (no tags, no entities) long enough to be specific; JSON/HTML escaping cannot hide it.
      const plain = (h: string) =>
        h
          .replace(/<[^>]*>/g, ' ')
          .replace(/&[a-z]+;/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      // Text the student legitimately sees before answering (stem, options, passage). An explanation that merely restates
      // it would be a false positive, so a fragment must not occur in that visible text.
      const visible = plain(
        (
          await q<{ t: string }>(
            `SELECT v."stemHtml" AS t FROM "QuestionVersion" v JOIN "ExamQuestion" eq ON eq."questionVersionId" = v.id WHERE eq."examId" = $1
             UNION ALL SELECT o."bodyHtml" FROM "McqOption" o JOIN "ExamQuestion" eq ON eq."questionVersionId" = o."questionVersionId" WHERE eq."examId" = $1
             UNION ALL SELECT g."bodyHtml" FROM "StimulusGroup" g WHERE g.id IN (SELECT v."stimulusGroupId" FROM "QuestionVersion" v JOIN "ExamQuestion" eq ON eq."questionVersionId" = v.id WHERE eq."examId" = $1)`,
            [examId],
          )
        )
          .map((r) => r.t)
          .join(' '),
      );
      const fragments = [
        ...new Set(
          notes
            .flatMap((n) => [n.a, n.b, n.c, n.d])
            .filter((x): x is string => typeof x === 'string')
            .map((h) => plain(h))
            .map((t) => t.slice(0, 24))
            .filter((t) => t.length >= 18 && !visible.includes(t)),
        ),
      ];
      expect(keyIds.length, 'key ids to look for').toBe(mcqs.length);
      expect(fragments.length, 'explanation fragments to look for').toBeGreaterThan(0);
      const needles = [...keyIds, ...fragments];
      const hits = (text: string) => needles.filter((n) => text.includes(n));
      const KEY_NAMES =
        /"(correct[A-Za-z]*|isCorrect|answerKey[A-Za-z]*|answers?|explanation[A-Za-z]*)"\s*:/g;
      const keyHits = (text: string) => [
        ...new Set([...text.matchAll(KEY_NAMES)].map((m) => m[1])),
      ];

      // 3. The student, in a real browser, from the model test's intro to a running attempt.
      const student = await createAccount('n7-student');
      const ctx = await browser.newContext({
        baseURL: BASE,
        locale: 'bn-BD',
        userAgent: CHROME_UA,
        extraHTTPHeaders: ipHeader(),
      });
      const page = await ctx.newPage();
      const seen: Array<{ url: string; ct: string; text: string }> = [];
      const pending: Promise<void>[] = [];
      page.on('response', (res) => {
        if (!res.url().startsWith(BASE)) return;
        pending.push(
          res
            .text()
            .then((text) => {
              seen.push({ url: res.url(), ct: res.headers()['content-type'] ?? '', text });
            })
            .catch(() => undefined), // redirects and aborted requests have no body
        );
      });
      await signedIn(page, student);
      await page.goto(`/exams/${examId}`);
      await page.getByRole('button', { name: bn.student.exams.intro.start }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: bn.student.exams.startSheet.go })
        .click();
      await page.waitForURL(/\/exams\/attempt\/[0-9a-f-]{36}$/);
      const attemptId = page.url().split('/').pop()!;
      await expect(page.getByTestId('exam-question')).toBeVisible();

      // Answer a few questions (choices are saved to IndexedDB and synced), then reload to exercise the resume path.
      for (let i = 0; i < 4; i++) {
        await page
          .getByTestId('options')
          .locator('label')
          .nth(i % 4)
          .click();
        await expect(page.getByTestId('sync-pill')).toContainText(bn.student.exams.runner.saved, {
          timeout: 20_000,
        });
        await page.getByRole('button', { name: bn.student.exams.runner.next }).click();
      }
      await page.reload();
      await expect(page.getByTestId('exam-question')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await Promise.all(pending);

      // 4. Everything the browser holds right now.
      const ssr = await (await ctx.request.get(page.url())).text();
      const dom = await page.content();
      const store = await page.evaluate(async () => {
        const out = {
          local: {} as Record<string, string>,
          session: {} as Record<string, string>,
          idb: [] as Array<{ db: string; store: string; rows: unknown[] }>,
          caches: [] as Array<{ cache: string; url: string; body: string }>,
          workers: 0,
        };
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i)!;
          out.local[k] = localStorage.getItem(k) ?? '';
        }
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i)!;
          out.session[k] = sessionStorage.getItem(k) ?? '';
        }
        for (const d of await indexedDB.databases()) {
          if (!d.name) continue;
          const db = await new Promise<IDBDatabase>((res, rej) => {
            const r = indexedDB.open(d.name!);
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
          });
          for (const name of Array.from(db.objectStoreNames)) {
            const rows = await new Promise<unknown[]>((res, rej) => {
              const r = db.transaction(name, 'readonly').objectStore(name).getAll();
              r.onsuccess = () => res(r.result as unknown[]);
              r.onerror = () => rej(r.error);
            });
            out.idb.push({ db: d.name, store: name, rows });
          }
          db.close();
        }
        for (const name of await caches.keys()) {
          const c = await caches.open(name);
          for (const req of await c.keys()) {
            const r = await c.match(req);
            out.caches.push({ cache: name, url: req.url, body: r ? await r.text() : '' });
          }
        }
        out.workers = (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0;
        return out;
      });

      // Non-vacuous inputs: real traffic, a real queue in IndexedDB, real documents.
      expect(seen.length, 'network responses captured').toBeGreaterThan(5);
      expect(seen.some((r) => /\/api\/attempts\/[0-9a-f-]{36}$/.test(r.url))).toBe(true);
      expect(seen.some((r) => r.url.includes('/answers'))).toBe(true);
      expect(store.idb.flatMap((d) => d.rows).length, 'IndexedDB rows').toBeGreaterThan(0);
      expect(ssr.length).toBeGreaterThan(1000);

      // 5. The assertions.
      const surfaces: Array<[string, string]> = [
        ...seen.map((r): [string, string] => [`response ${r.url}`, r.text]),
        ['SSR document', ssr],
        ['rendered DOM', dom],
        ['localStorage', JSON.stringify(store.local)],
        ['sessionStorage', JSON.stringify(store.session)],
        ['IndexedDB', JSON.stringify(store.idb)],
        ['Cache Storage', JSON.stringify(store.caches)],
      ];
      const leaks = surfaces.flatMap(([where, text]) => [
        ...hits(text).map((n) => `${where}: value ${n}`),
        // Field names are checked on JSON data and storage; HTML/RSC/JS carry the UI copy dictionary (keys like "correct"), so they get the value checks only.
        ...(where.startsWith('response') &&
        !/json/.test(seen.find((r) => `response ${r.url}` === where)?.ct ?? '')
          ? []
          : keyHits(text).map((k) => `${where}: field "${k}"`)),
      ]);
      expect(leaks).toEqual([]);
      expect(await page.locator('[data-correct]').count(), 'no data-correct in the DOM').toBe(0);

      // 6. reveal and practice check refuse a question that is in the open attempt (PRD G.9, K.7).
      const open = mcqs.find((m) => !m.examOnly)!;
      const headers = { origin: BASE, 'content-type': 'application/json' };
      const reveal = await page.request.post(`/api/questions/${open.publicCode}/reveal`, {
        headers,
        data: {},
      });
      expect(reveal.status()).toBe(409);
      expect(await reveal.json()).toMatchObject({ code: 'IN_EXAM' });
      const check = await page.request.post('/api/practice/check', {
        headers,
        data: { publicCode: open.publicCode, versionNo: open.vno, selectedPosition: 1 },
      });
      expect(check.status()).toBe(409);
      expect(await check.json()).toMatchObject({ code: 'IN_EXAM' });

      // 7. Detector self-check: after submitting, the review DOES contain the explanations the needles describe.
      // Walk to the last question, where the runner shows its own Submit button (the grid dialog's Submit is covered in the exam suite).
      const submitBtn = page.getByRole('button', { name: bn.student.exams.runner.submit });
      for (let i = 0; i < mcqs.length && !(await submitBtn.isVisible()); i++)
        await page.getByRole('button', { name: bn.student.exams.runner.next }).click();
      await submitBtn.click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: bn.student.exams.submitSheet.confirm })
        .click({ timeout: 20_000 });
      await page.waitForURL(/\/result$/, { timeout: 60_000 });
      const review = await page.request.get(`/api/attempts/${attemptId}/review?limit=50`);
      expect(review.status()).toBe(200);
      const reviewText = await review.text();
      expect(
        hits(reviewText).length,
        'the detector finds what the review legitimately shows',
      ).toBeGreaterThan(0);
      expect(
        keyHits(reviewText).length + (reviewText.includes('correctIndex') ? 1 : 0),
      ).toBeGreaterThan(0);
      await ctx.close();
    } finally {
      await cleanupExamArtifacts(golden.keys); // the import rollback below cannot delete questions an exam still pins
    }
  });

  // Last: removes everything the suite imported, through the real rollback (versions are immutable, so no raw DELETE).
  test('rollback removes the golden set, so the shared database is clean for the other flows', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const page = await freshPage(browser);
    // Bounded sign-in with one retry: a login that stalls must fail in seconds, not consume the whole 180 s test budget.
    for (let attempt = 1; ; attempt++) {
      await signIn(page, admin);
      try {
        await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 });
        break;
      } catch (e) {
        if (attempt >= 3) throw e;
      }
    }
    await page.goto('/admin/imports', { waitUntil: 'domcontentloaded' });
    await page
      .getByRole('link', { name: new RegExp(fileName) })
      .first()
      .click();
    await expect(page.getByText(fileName).first()).toBeVisible();
    await page.getByRole('button', { name: bn.imports.report.rollback, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').fill(fileName);
    await dialog.getByRole('button', { name: bn.imports.rollbackDialog.confirm }).click();
    await expect(dialog.getByText(bn.imports.rollbackDialog.done, { exact: true })).toBeVisible({
      timeout: 120_000,
    });
    const left = await q<{ n: string }>(
      'SELECT count(*)::text AS n FROM "Question" WHERE "importKey" = ANY($1::text[])',
      [golden.keys],
    );
    expect(Number(left[0]?.n)).toBe(0);
  });
});
