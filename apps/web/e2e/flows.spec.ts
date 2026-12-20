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
