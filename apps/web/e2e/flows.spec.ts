import { expect, test, type Browser, type Page } from '@playwright/test';
import { Pool } from 'pg';
import { bn } from '../src/i18n/bn';

// HTTP-level flows (P1-S2 acceptance, PRD B.1 #9 / L.5 / L.10). Real app, real PostgreSQL, real Better Auth.
const BASE = 'http://localhost:3101';
const DB =
  process.env.E2E_DATABASE_URL ?? 'postgresql://hsc_owner:hsc_test_password@localhost:5433/hsc_e2e';
const PASSWORD = 'correct-horse-battery';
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
    await browser.newContext({ baseURL: BASE, locale: 'bn-BD', extraHTTPHeaders: ipHeader() })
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
    // Unbuilt screens are not offered, and a missing route is the staff 404 (link back to the admin home).
    const res = await page.goto('/admin/imports');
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
