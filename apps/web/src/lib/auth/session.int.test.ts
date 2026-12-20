import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { listOwnSessions, revokeOwnSession } from './devices';
import { DomainError } from './errors';
import { resolveSession } from './session';
import { suspendUser } from './actions';
import { cookieHeaderFrom, makeTestAuth } from './test-auth';
import { makeUser, testPrisma, wipeUsers } from './test-helpers';
import { invalidateUserCache } from './user-context';

const prisma = testPrisma();
const { auth } = makeTestAuth(prisma);

const PHONE =
  'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const LAPTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const PW = 'correct horse battery';

beforeEach(() => wipeUsers(prisma));
afterAll(async () => {
  await wipeUsers(prisma);
  await prisma.$disconnect();
});

/** Sign up once, then sign in from a device; returns the Cookie headers the browser would send. */
async function device(email: string, ua: string, firstTime = false) {
  if (firstTime) await auth.api.signUpEmail({ body: { email, password: PW, name: 'Rahim' } });
  const r = await auth.api.signInEmail({
    body: { email, password: PW },
    headers: new Headers({ 'user-agent': ua }),
    returnHeaders: true,
  });
  return { cookies: cookieHeaderFrom(r.headers), token: r.response.token };
}

describe('C.1 acceptance: two devices, remote sign-out', () => {
  it('a student signs in on two devices, sees both, and signs one out remotely', async () => {
    await device('two@example.com', PHONE, true);
    const phone = await device('two@example.com', PHONE);
    const laptop = await device('two@example.com', LAPTOP);

    const me = await resolveSession(prisma, auth, laptop.cookies);
    expect(me).not.toBeNull();
    const list = await listOwnSessions(prisma, me!.user, me!.sessionId);
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(list.filter((d) => d.isCurrent)).toHaveLength(1);
    expect(list.find((d) => d.isCurrent)).toMatchObject({ browser: 'Chrome', os: 'Windows' });
    expect(list.some((d) => d.os === 'Android')).toBe(true);

    // The DTO never carries the bearer token or an IP.
    for (const d of list)
      expect(Object.keys(d).sort()).toEqual(['browser', 'id', 'isCurrent', 'lastActiveAt', 'os']);
    expect(JSON.stringify(list)).not.toContain(phone.token);

    // Sign the phone out from the laptop.
    const phoneSession = await resolveSession(prisma, auth, phone.cookies);
    await revokeOwnSession(prisma, me!.user, phoneSession!.sessionId);
    expect(await resolveSession(prisma, auth, phone.cookies)).toBeNull();
    expect(await resolveSession(prisma, auth, laptop.cookies)).not.toBeNull();
  });

  it("cannot revoke another user's session; the attempt looks like an unknown id", async () => {
    const a = await device('a@example.com', PHONE, true);
    const b = await device('b@example.com', LAPTOP, true);
    const meA = await resolveSession(prisma, auth, a.cookies);
    const meB = await resolveSession(prisma, auth, b.cookies);
    await expect(revokeOwnSession(prisma, meA!.user, meB!.sessionId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(await resolveSession(prisma, auth, b.cookies)).not.toBeNull();
    await expect(revokeOwnSession(prisma, meA!.user, meB!.sessionId)).rejects.toBeInstanceOf(
      DomainError,
    );
  });
});

describe('C.1 acceptance: staff 12 h, suspension', () => {
  it('a staff session is rejected 12 h after sign-in even though its rolling expiresAt is far in the future', async () => {
    await auth.api.signUpEmail({ body: { email: 'st@example.com', password: PW, name: 'S' } });
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'st@example.com' } });
    await prisma.userRole.create({ data: { userId: u.id, role: 'CONTENT_EDITOR' } });
    invalidateUserCache(u.id);
    const d = await device('st@example.com', LAPTOP);

    expect(await resolveSession(prisma, auth, d.cookies)).not.toBeNull();

    const row = await prisma.session.findFirstOrThrow({ where: { token: d.token } });
    // Simulate a rolling refresh that pushed expiresAt out, and a sign-in 12 h 1 min ago.
    await prisma.session.update({
      where: { id: row.id },
      data: {
        createdAt: new Date(Date.now() - (12 * 3600 + 60) * 1000),
        expiresAt: new Date(Date.now() + 30 * 86400_000),
      },
    });
    expect(await resolveSession(prisma, auth, d.cookies)).toBeNull();
    expect(await prisma.session.count({ where: { id: row.id } })).toBe(0); // and it is cleaned up
  });

  it('promotion mid-session applies the staff limit to an already old student session', async () => {
    const d = await device('promo@example.com', LAPTOP, true);
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'promo@example.com' } });
    await prisma.session.updateMany({
      where: { userId: u.id },
      data: { createdAt: new Date(Date.now() - 20 * 3600_000) },
    });
    expect(await resolveSession(prisma, auth, d.cookies)).not.toBeNull(); // still a student: fine
    await prisma.userRole.create({ data: { userId: u.id, role: 'ADMIN' } });
    invalidateUserCache(u.id);
    expect(await resolveSession(prisma, auth, d.cookies)).toBeNull();
  });

  it("a suspended user's open tab gets 401 on the very next request", async () => {
    const admin = await makeUser(prisma, { roles: ['STUDENT', 'ADMIN'] });
    const d = await device('victim@example.com', PHONE, true);
    const me = await resolveSession(prisma, auth, d.cookies); // warms the user cache
    expect(me).not.toBeNull();

    await suspendUser(
      prisma,
      { user: admin, ipHash: null },
      { targetUserId: me!.user.id, reason: 'test' },
    );

    expect(await resolveSession(prisma, auth, d.cookies)).toBeNull(); // 401, no waiting for the 60 s TTL
  });
});
