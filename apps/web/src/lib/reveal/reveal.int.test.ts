import { uuidv7 } from '@hsc/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makeUser } from '@/lib/auth/test-helpers';
import type { AuthUser } from '@/lib/auth/authorize';
import { admin, prisma, wipe } from '@/lib/imports/test-support';
import {
  BLOCK,
  DRAFT,
  EXAM_ONLY,
  MARK,
  SAMPLE,
  buildPublicWorld,
  openChapters,
} from '@/lib/public-test-world';
import { resolveGuestIdentity } from './guest-limits';
import { revealQuestion, type RevealCaller } from './reveal';

// PRD K.3, K.7, L.2, N.4 #14, N.7: the reveal service against real PostgreSQL.
const SECRET = 's'.repeat(40);
let mcqCode: (n: number) => string;
let cqCode: string;
let student: AuthUser;

beforeAll(async () => {
  ({ mcqCode, cqCode } = await buildPublicWorld());
  student = await makeUser(prisma, { roles: ['STUDENT'] });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.guestRevealCounter.deleteMany();
  await prisma.appSetting.deleteMany();
  await openChapters();
});

const guest = (deviceId?: string, ipScopeKey = 'ip-a'): RevealCaller => ({
  user: null,
  guest: deviceId ? { deviceId, newCookieValue: null } : resolveGuestIdentity(SECRET, undefined),
  ipScopeKey,
});
const asUser = (user: AuthUser): RevealCaller => ({ user, guest: null, ipScopeKey: 'ip-a' });
const counter = (scopeType: 'DEVICE' | 'IP_RANGE') =>
  prisma.guestRevealCounter.findMany({
    where: { scopeType },
    select: { scopeKey: true, count: true },
  });

describe('visibility', () => {
  it('404s for draft, sample, examOnly, unknown and malformed codes, for guests and users alike', async () => {
    for (const code of [DRAFT, SAMPLE, EXAM_ONLY].map(mcqCode).concat('QZZZZZZ')) {
      expect((await revealQuestion(prisma, code, guest())).status, code).toBe(404);
      expect((await revealQuestion(prisma, code, asUser(student))).status, code).toBe(404);
    }
    expect(await counter('DEVICE')).toEqual([]); // a refused request burns no quota
  });
});

describe('reveal payload', () => {
  it('MCQ: correct option, explanation and option notes for a guest', async () => {
    const r = await revealQuestion(prisma, mcqCode(3), guest());
    expect(r.status).toBe(200);
    if (r.status !== 200 || r.body.type !== 'MCQ') throw new Error('unexpected');
    expect(r.body.correctPosition).toBe(3);
    expect(r.body.explanation?.conceptHtml).toContain(`${MARK}CONCEPT-3`);
    expect(r.body.optionNotes.map((n) => n.position)).toEqual([1, 2, 3, 4]);
    expect(r.body.optionNotes[0]?.noteHtml).toContain(`${MARK}NOTE-3-1`);
    expect(r.body.aiAssisted).toBe(false);
  });

  it('CQ: a guest gets 401 LOGIN_REQUIRED and no quota is used; a signed-in user gets all four answers', async () => {
    const g = guest();
    expect(await revealQuestion(prisma, cqCode, g)).toEqual({
      status: 401,
      code: 'LOGIN_REQUIRED',
    });
    expect(await counter('DEVICE')).toEqual([]);
    const r = await revealQuestion(prisma, cqCode, asUser(student));
    expect(r.status).toBe(200);
    if (r.status !== 200 || r.body.type !== 'CQ') throw new Error('unexpected');
    expect(r.body.answers.map((a) => a.label)).toEqual(['KA', 'KHA', 'GA', 'GHA']);
    expect(r.body.answers[2]?.answerHtml).toContain(`${MARK}CQ-GA`);
  });

  it('signed-in users are not counted against the guest limits', async () => {
    for (let i = 0; i < 12; i++)
      expect((await revealQuestion(prisma, mcqCode(1), asUser(student))).status).toBe(200);
    expect(await counter('DEVICE')).toEqual([]);
  });
});

describe('guest limits (K.3, N.4 #14)', () => {
  it('allows 10 reveals per device per day, then 429, and a refused request does not count', async () => {
    const g = guest();
    for (let i = 0; i < 10; i++)
      expect((await revealQuestion(prisma, mcqCode(1), g)).status, `#${i + 1}`).toBe(200);
    expect(await revealQuestion(prisma, mcqCode(1), g)).toEqual({
      status: 429,
      code: 'GUEST_LIMIT_REACHED',
    });
    expect(await revealQuestion(prisma, mcqCode(2), g)).toEqual({
      status: 429,
      code: 'GUEST_LIMIT_REACHED',
    });
    expect((await counter('DEVICE')).map((c) => c.count)).toEqual([10]);
    expect((await counter('IP_RANGE')).map((c) => c.count)).toEqual([10]); // the IP counter did not move either
  });

  it('gives two devices behind one IP range 10 each', async () => {
    const a = guest();
    const b = guest();
    for (let i = 0; i < 10; i++) {
      expect((await revealQuestion(prisma, mcqCode(1), a)).status).toBe(200);
      expect((await revealQuestion(prisma, mcqCode(1), b)).status).toBe(200);
    }
    expect((await revealQuestion(prisma, mcqCode(1), a)).status).toBe(429);
    expect((await revealQuestion(prisma, mcqCode(1), b)).status).toBe(429);
  });

  it('stops cookie-less clients (a new device every time) at the IP-range ceiling, read from AppSetting', async () => {
    await prisma.appSetting.create({ data: { key: 'guestRevealsPerIpRangePerDay', value: 5 } });
    for (let i = 0; i < 5; i++)
      expect((await revealQuestion(prisma, mcqCode(1), guest())).status).toBe(200);
    expect((await revealQuestion(prisma, mcqCode(1), guest())).status).toBe(429);
    expect((await revealQuestion(prisma, mcqCode(1), guest(undefined, 'ip-other'))).status).toBe(
      200,
    );
  });

  it('reads the per-device limit from AppSetting and falls back to 10 on an invalid value', async () => {
    await prisma.appSetting.create({ data: { key: 'guestRevealsPerDay', value: 2 } });
    const a = guest();
    expect((await revealQuestion(prisma, mcqCode(1), a)).status).toBe(200);
    expect((await revealQuestion(prisma, mcqCode(1), a)).status).toBe(200);
    expect((await revealQuestion(prisma, mcqCode(1), a)).status).toBe(429);
    await prisma.appSetting.update({
      where: { key: 'guestRevealsPerDay' },
      data: { value: 'ten' },
    });
    const b = guest();
    for (let i = 0; i < 10; i++)
      expect((await revealQuestion(prisma, mcqCode(1), b)).status).toBe(200);
    expect((await revealQuestion(prisma, mcqCode(1), b)).status).toBe(429);
  });

  it('counts by Asia/Dhaka day: 23:59 and 00:00 Dhaka are different days', async () => {
    const g = guest();
    const lateDhaka = new Date('2026-03-10T17:59:00Z'); // 23:59 on 10 March in Dhaka
    const nextDhaka = new Date('2026-03-10T18:00:00Z'); // 00:00 on 11 March
    for (let i = 0; i < 10; i++) await revealQuestion(prisma, mcqCode(1), g, lateDhaka);
    expect((await revealQuestion(prisma, mcqCode(1), g, lateDhaka)).status).toBe(429);
    expect((await revealQuestion(prisma, mcqCode(1), g, nextDhaka)).status).toBe(200);
  });

  it('never exceeds the limit under concurrency', async () => {
    const g = guest();
    const results = await Promise.all(
      Array.from({ length: 16 }, () => revealQuestion(prisma, mcqCode(1), g)),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(10);
    expect(results.filter((r) => r.status === 429)).toHaveLength(6);
  });

  it('stores an HMAC of the IP range, never a raw address', async () => {
    await revealQuestion(prisma, mcqCode(1), guest(undefined, 'a'.repeat(64)));
    const ip = await counter('IP_RANGE');
    expect(ip).toHaveLength(1);
    expect(ip[0]?.scopeKey).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('409 IN_EXAM (PRD K.7, N.7)', () => {
  async function openAttempt(
    user: AuthUser,
    questionNumbers: number[],
    status: 'IN_PROGRESS' | 'SUBMITTED' = 'IN_PROGRESS',
  ) {
    const exam = await prisma.exam.create({
      data: {
        id: uuidv7(),
        kind: 'CUSTOM',
        title: 't',
        ownerType: 'STUDENT',
        createdById: admin.id,
        durationSeconds: 600,
      },
    });
    const attempt = await prisma.examAttempt.create({
      data: {
        id: uuidv7(),
        examId: exam.id,
        userId: user.id,
        attemptNo: 1,
        status,
        startedAt: new Date(),
        deadlineAt: new Date(Date.now() + 600_000),
        activeDeviceId: 'dev',
        activeDeviceSince: new Date(),
      },
    });
    for (const [i, n] of questionNumbers.entries()) {
      const q = await prisma.question.findUniqueOrThrow({
        where: { publicCode: mcqCode(n) },
        select: { id: true, currentVersionId: true },
      });
      await prisma.attemptItem.create({
        data: {
          id: uuidv7(),
          attemptId: attempt.id,
          position: i + 1,
          questionId: q.id,
          questionVersionId: q.currentVersionId as string,
          optionOrder: [],
          marks: 1,
          negativeMarks: 0,
        },
      });
    }
    return attempt;
  }

  it("refuses the reveal for a question inside the signed-in user's open attempt only", async () => {
    const attempt = await openAttempt(student, [4, 5]);
    expect(await revealQuestion(prisma, mcqCode(4), asUser(student))).toEqual({
      status: 409,
      code: 'IN_EXAM',
    });
    expect(await revealQuestion(prisma, mcqCode(5), asUser(student))).toEqual({
      status: 409,
      code: 'IN_EXAM',
    });
    expect((await revealQuestion(prisma, mcqCode(6), asUser(student))).status).toBe(200);
    const other = await makeUser(prisma, { roles: ['STUDENT'] });
    expect((await revealQuestion(prisma, mcqCode(4), asUser(other))).status).toBe(200);
    expect((await revealQuestion(prisma, mcqCode(4), guest())).status).toBe(200);
    await prisma.examAttempt.update({ where: { id: attempt.id }, data: { status: 'SUBMITTED' } });
    expect((await revealQuestion(prisma, mcqCode(4), asUser(student))).status).toBe(200);
  });

  it('applies to a block member the same way', async () => {
    await openAttempt(student, [BLOCK[0] as number]);
    expect(
      (await revealQuestion(prisma, mcqCode(BLOCK[0] as number), asUser(student))).status,
    ).toBe(409);
    expect(
      (await revealQuestion(prisma, mcqCode(BLOCK[1] as number), asUser(student))).status,
    ).toBe(200);
  });
});
