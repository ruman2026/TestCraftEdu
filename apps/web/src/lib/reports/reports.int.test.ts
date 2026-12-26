import { uuidv7, type Role } from '@hsc/db';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resolveInput } from '@/dto/admin/reports';
import type { ReportInput } from '@/dto/student/reports';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { loadQuestionPage } from '@/lib/question-page';
import { refreshQuestionSearch } from '@/lib/questions/search';
import { PLAIN, buildPublicWorld, DRAFT, EXAM_ONLY, SAMPLE } from '@/lib/public-test-world';
import { searchQuestions } from '@/lib/search/search';
import { createReportLimits } from './limits';
import { listMyReports } from './mine';
import { listReportGroups } from './queue';
import { hideQuestionForCopyright, markInReview, resolveReports } from './resolve';
import { submitReport, type ReportCaller } from './submit';

// PRD C.8, L.4, J.8, N.4 (P2-S5) against real PostgreSQL: submit + merge, the 20/h and 3/h throttles, the role and
// subject-scope matrix, the grouped queue, FIXED / Not a mistake / Duplicate closing reports the reporter then sees in
// "My reports", and OV-35 (Admin-only copyright hide: out of search and the public page, search row refreshed, audit row).

let mcqCode: (n: number) => string;
let student: AuthUser;
let other: AuthUser;
const staff = {} as Record<Role, AuthUser>;
const ACTOR_ROLES: Role[] = [
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
  'STUDENT',
  'TEACHER',
];
const actor = (user: AuthUser) => ({ user, ipHash: null });
const asUser = (user: AuthUser): ReportCaller => ({
  user,
  guestFingerprint: null,
  ipScopeKey: 'ip-a',
});
const asGuest = (fp: string, ip = 'ip-a'): ReportCaller => ({
  user: null,
  guestFingerprint: fp,
  ipScopeKey: ip,
});
const freshLimits = () => createReportLimits(() => 1_000_000);

beforeAll(async () => {
  ({ mcqCode } = await buildPublicWorld());
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  other = await makeUser(prisma, { roles: ['STUDENT'] });
  for (const r of ACTOR_ROLES) staff[r] = await makeUser(prisma, { roles: [r] });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.mistakeReport.deleteMany();
});
afterEach(async () => {
  // OV-35 tests hide a question: put every question back to PUBLISHED with a fresh search row.
  const hidden = await prisma.question.findMany({
    where: { status: 'HIDDEN_PENDING_REVIEW' },
    select: { id: true },
  });
  for (const q of hidden) {
    await prisma.$transaction(async (tx) => {
      await tx.question.update({ where: { id: q.id }, data: { status: 'PUBLISHED' } });
      await refreshQuestionSearch(q.id, tx);
    });
  }
});

const send = (
  caller: ReportCaller,
  n: number,
  category: ReportInput['category'] = 'WRONG_ANSWER',
  comment?: string,
  limits = freshLimits(),
) =>
  submitReport(
    prisma,
    { publicCode: mcqCode(n), category, ...(comment ? { comment } : {}) },
    caller,
    limits,
  );
const idOf = async (n: number) =>
  (
    await prisma.question.findUniqueOrThrow({
      where: { publicCode: mcqCode(n) },
      select: { id: true },
    })
  ).id;

describe('submit (C.8)', () => {
  it('a student report pins the version reported and stores the comment', async () => {
    const out = await send(asUser(student), 3, 'TYPO', '  একটি বানান ভুল  ');
    expect(out).toEqual({ status: 200, body: { ok: true, merged: false, signedIn: true } });
    const row = await prisma.mistakeReport.findFirstOrThrow({ where: { userId: student.id } });
    const q = await prisma.question.findUniqueOrThrow({ where: { id: row.questionId } });
    expect(row.questionVersionId).toBe(q.currentVersionId);
    expect(row).toMatchObject({
      status: 'OPEN',
      category: 'TYPO',
      comment: 'একটি বানান ভুল',
      guestFingerprint: null,
    });
  });

  it('a draft, sample, exam-only or unknown question is 404 and creates nothing', async () => {
    for (const n of [DRAFT, SAMPLE, EXAM_ONLY])
      expect((await send(asUser(student), n)).status).toBe(404);
    const unknown = await submitReport(
      prisma,
      { publicCode: 'Q000000', category: 'OTHER' },
      asUser(student),
      freshLimits(),
    );
    expect(unknown.status).toBe(404);
    expect(await prisma.mistakeReport.count()).toBe(0);
  });

  it('a guest can report; the row holds a fingerprint and no user', async () => {
    expect(await send(asGuest('fp-1'), 4)).toEqual({
      status: 200,
      body: { ok: true, merged: false, signedIn: false },
    });
    const row = await prisma.mistakeReport.findFirstOrThrow();
    expect(row).toMatchObject({ userId: null, guestFingerprint: 'fp-1' });
  });

  it('a guest with no fingerprint is refused (the device cookie is the identity)', async () => {
    const out = await submitReport(
      prisma,
      { publicCode: mcqCode(4), category: 'TYPO' },
      asGuest(null as unknown as string),
      freshLimits(),
    );
    expect(out.status).toBe(403);
  });

  it('the database refuses a row with no reporter, two reporters, or a comment over 500 characters', async () => {
    const q = await prisma.question.findUniqueOrThrow({ where: { publicCode: mcqCode(1) } });
    const base = {
      id: uuidv7(),
      questionId: q.id,
      questionVersionId: q.currentVersionId as string,
      category: 'OTHER' as const,
    };
    await expect(prisma.mistakeReport.create({ data: base })).rejects.toThrow();
    await expect(
      prisma.mistakeReport.create({
        data: { ...base, id: uuidv7(), userId: student.id, guestFingerprint: 'x' },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.mistakeReport.create({
        data: { ...base, id: uuidv7(), userId: student.id, comment: 'ক'.repeat(501) },
      }),
    ).rejects.toThrow();
    await prisma.mistakeReport.create({
      data: { ...base, id: uuidv7(), userId: student.id, comment: 'ক'.repeat(500) },
    });
  });
});

describe('merge duplicate open reports (C.8)', () => {
  it('the same student on the same question merges: one row, latest category, comment kept unless replaced', async () => {
    const limits = freshLimits();
    const a = await send(asUser(student), 5, 'TYPO', 'প্রথম', limits);
    const b = await send(asUser(student), 5, 'WRONG_ANSWER', undefined, limits);
    expect([a, b]).toEqual([
      { status: 200, body: { ok: true, merged: false, signedIn: true } },
      { status: 200, body: { ok: true, merged: true, signedIn: true } },
    ]);
    let rows = await prisma.mistakeReport.findMany({ where: { userId: student.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ category: 'WRONG_ANSWER', comment: 'প্রথম' });
    await send(asUser(student), 5, 'WRONG_ANSWER', 'দ্বিতীয়', limits);
    rows = await prisma.mistakeReport.findMany({ where: { userId: student.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.comment).toBe('দ্বিতীয়');
  });

  it('merges while IN_REVIEW too, but a closed report is not reopened: a new one is filed', async () => {
    const limits = freshLimits();
    await send(asUser(student), 6, 'TYPO', undefined, limits);
    await markInReview(prisma, actor(staff.CONTENT_EDITOR), { publicCode: mcqCode(6) });
    expect((await send(asUser(student), 6, 'TYPO', undefined, limits)).status).toBe(200);
    expect(await prisma.mistakeReport.count({ where: { userId: student.id } })).toBe(1);
    await resolveReports(prisma, actor(staff.CONTENT_EDITOR), {
      publicCode: mcqCode(6),
      outcome: 'FIXED',
    });
    expect(await send(asUser(student), 6, 'TYPO', undefined, limits)).toEqual({
      status: 200,
      body: { ok: true, merged: false, signedIn: true },
    });
    expect(await prisma.mistakeReport.count({ where: { userId: student.id } })).toBe(2);
  });

  it('different students and different questions stay separate; a guest merges by fingerprint', async () => {
    const limits = freshLimits();
    await send(asUser(student), 7, 'TYPO', undefined, limits);
    await send(asUser(other), 7, 'TYPO', undefined, limits);
    await send(asUser(student), 8, 'TYPO', undefined, limits);
    expect(await prisma.mistakeReport.count()).toBe(3);
    await send(asGuest('fp-9'), 9);
    await send(asGuest('fp-9'), 9, 'TYPO');
    expect(await prisma.mistakeReport.count({ where: { guestFingerprint: 'fp-9' } })).toBe(1);
  });

  it('five simultaneous submits leave exactly one live row', async () => {
    const limits = freshLimits();
    const all = await Promise.all(
      [1, 2, 3, 4, 5].map(() => send(asUser(student), 10, 'TYPO', undefined, limits)),
    );
    expect(all.every((r) => r.status === 200)).toBe(true);
    expect(all.filter((r) => r.status === 200 && !r.body.merged)).toHaveLength(1);
    expect(await prisma.mistakeReport.count({ where: { userId: student.id } })).toBe(1);
  });
});

describe('throttles (L.4)', () => {
  it('signed-in: 20 per hour, the 21st is 429 with Retry-After and creates no row', async () => {
    const now = { t: 1_000_000 };
    const limits = createReportLimits(() => now.t);
    for (let i = 0; i < 20; i++)
      expect(
        (await send(asUser(student), PLAIN[i % PLAIN.length] as number, 'TYPO', undefined, limits))
          .status,
      ).toBe(200);
    const before = await prisma.mistakeReport.count();
    const over = await send(asUser(student), 1, 'TYPO', undefined, limits);
    expect(over).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
    if (over.status === 429) expect(over.retryAfterSeconds).toBeGreaterThan(0);
    expect(await prisma.mistakeReport.count()).toBe(before);
    expect((await send(asUser(other), 1, 'TYPO', undefined, limits)).status).toBe(200); // per account
    now.t += 60 * 60 * 1000; // an hour later the bucket is full again
    expect((await send(asUser(student), 1, 'TYPO', undefined, limits)).status).toBe(200);
  });

  it('guest: 3 per hour per device, and 30 per IP range (CGNAT) even with a fresh device each time', async () => {
    const limits = createReportLimits(() => 1_000_000);
    for (const n of [1, 2, 3])
      expect((await send(asGuest('fp-a', 'ip-1'), n, 'TYPO', undefined, limits)).status).toBe(200);
    expect(await send(asGuest('fp-a', 'ip-2'), 4, 'TYPO', undefined, limits)).toMatchObject({
      status: 429,
      signedIn: false,
    }); // same device, new IP
    // cookies cleared on one network: every request is a new device but the IP range is the same (30 an hour, P2-S10a)
    for (let i = 0; i < 30; i++)
      expect(
        (await send(asGuest(`fp-new-${i}`, 'ip-3'), (i % 20) + 1, 'TYPO', undefined, limits))
          .status,
        `device ${i}`,
      ).toBe(200);
    expect((await send(asGuest('fp-new-99', 'ip-3'), 8, 'TYPO', undefined, limits)).status).toBe(
      429,
    );
    // a different device on a different network is unaffected, and a signed-in student is never held by guest buckets
    expect((await send(asGuest('fp-b', 'ip-4'), 8, 'TYPO', undefined, limits)).status).toBe(200);
    expect((await send(asUser(student), 8, 'TYPO', undefined, limits)).status).toBe(200);
  });

  it('a blocked guest does not burn the other bucket (nothing consumed unless both allow)', async () => {
    const limits = createReportLimits(() => 1_000_000);
    for (const n of [1, 2, 3]) await send(asGuest('fp-c', 'ip-5'), n, 'TYPO', undefined, limits);
    for (let i = 0; i < 5; i++) await send(asGuest('fp-c', 'ip-6'), 4, 'TYPO', undefined, limits); // blocked by the device
    expect((await send(asGuest('fp-d', 'ip-6'), 4, 'TYPO', undefined, limits)).status).toBe(200); // ip-6 still has its budget
  });
});

describe('who can handle reports (C.0, B.1 #9)', () => {
  it('queue: guest 401, student and teacher 403; editor, content admin, admin, super admin 200', async () => {
    expect(await listReportGroups(prisma, null)).toMatchObject({ status: 401 });
    expect(await listReportGroups(prisma, staff.STUDENT)).toMatchObject({ status: 403 });
    expect(await listReportGroups(prisma, staff.TEACHER)).toMatchObject({ status: 403 });
    for (const r of ['CONTENT_EDITOR', 'CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'] as const)
      expect((await listReportGroups(prisma, staff[r])).status).toBe(200);
  });

  it('mark in review / resolve: students and teachers are forbidden and nothing changes', async () => {
    await send(asUser(student), 11, 'TYPO');
    for (const r of ['STUDENT', 'TEACHER'] as const) {
      expect(await markInReview(prisma, actor(staff[r]), { publicCode: mcqCode(11) })).toEqual({
        ok: false,
        error: 'forbidden',
      });
      expect(
        await resolveReports(prisma, actor(staff[r]), {
          publicCode: mcqCode(11),
          outcome: 'FIXED',
        }),
      ).toEqual({ ok: false, error: 'forbidden' });
    }
    expect((await prisma.mistakeReport.findFirstOrThrow()).status).toBe('OPEN');
  });

  it('a Content Editor with subject assignments only handles those subjects; an unassigned editor handles all', async () => {
    await send(asUser(student), 12, 'TYPO');
    const physics = await prisma.subject.findFirstOrThrow({
      where: { slug: 'physics' },
      select: { id: true },
    });
    const elsewhere: AuthUser = { ...staff.CONTENT_EDITOR, editorSubjectIds: [uuidv7()] };
    const inScope: AuthUser = { ...staff.CONTENT_EDITOR, editorSubjectIds: [physics.id] };
    const queue = async (u: AuthUser) => {
      const r = await listReportGroups(prisma, u);
      return r.status === 200 ? r.body.groups.map((g) => g.publicCode) : [];
    };
    expect(await queue(elsewhere)).toEqual([]);
    expect(await queue(inScope)).toEqual([mcqCode(12)]);
    expect(await queue(staff.CONTENT_EDITOR)).toEqual([mcqCode(12)]);
    expect(
      await resolveReports(prisma, actor(elsewhere), { publicCode: mcqCode(12), outcome: 'FIXED' }),
    ).toEqual({ ok: false, error: 'forbidden' });
    expect(await markInReview(prisma, actor(elsewhere), { publicCode: mcqCode(12) })).toEqual({
      ok: false,
      error: 'forbidden',
    });
    expect((await prisma.mistakeReport.findFirstOrThrow()).status).toBe('OPEN');
    expect((await markInReview(prisma, actor(inScope), { publicCode: mcqCode(12) })).ok).toBe(true);
  });

  it('OV-35 hide: Admin and Super Admin only; editor, content admin, student and teacher are forbidden and nothing changes', async () => {
    for (const r of ['CONTENT_EDITOR', 'CONTENT_ADMIN', 'STUDENT', 'TEACHER'] as const)
      expect(
        await hideQuestionForCopyright(prisma, actor(staff[r]), { publicCode: mcqCode(13) }),
      ).toEqual({ ok: false, error: 'forbidden' });
    expect(
      (await prisma.question.findUniqueOrThrow({ where: { publicCode: mcqCode(13) } })).status,
    ).toBe('PUBLISHED');
    expect(
      (await hideQuestionForCopyright(prisma, actor(staff.ADMIN), { publicCode: mcqCode(13) })).ok,
    ).toBe(true);
    expect(
      (
        await hideQuestionForCopyright(prisma, actor(staff.SUPER_ADMIN), {
          publicCode: mcqCode(14),
        })
      ).ok,
    ).toBe(true);
  });
});

describe('the queue (J.8)', () => {
  it('groups by question; signed-in reporters weigh higher; the oldest breaks ties; overdue after 48 hours', async () => {
    const limits = freshLimits();
    await send(asGuest('fp-q1'), 15, 'TYPO', undefined, limits); // 1 guest
    await send(asGuest('fp-q2'), 16, 'TYPO', undefined, limits);
    await send(asGuest('fp-q3'), 16, 'TYPO', undefined, limits); // 2 guests
    await send(asUser(student), 17, 'TYPO', undefined, limits); // 1 signed in: first
    const old = new Date(Date.now() - 50 * 3_600_000);
    await prisma.mistakeReport.updateMany({
      where: { questionId: await idOf(15) },
      data: { createdAt: old },
    });
    const r = await listReportGroups(prisma, staff.CONTENT_EDITOR);
    if (r.status !== 200) throw new Error('unexpected');
    expect(r.body.groups.map((g) => g.publicCode)).toEqual([mcqCode(17), mcqCode(16), mcqCode(15)]);
    expect(r.body.groups.map((g) => g.total)).toEqual([1, 2, 1]);
    expect(r.body.openCount).toBe(3);
    const q15 = r.body.groups.find((g) => g.publicCode === mcqCode(15));
    expect(q15).toMatchObject({ overdue: true });
    expect(q15?.ageHours).toBeGreaterThanOrEqual(50);
    expect(r.body.groups.find((g) => g.publicCode === mcqCode(16))?.overdue).toBe(false);
    // reporter identity never leaves the server: only "student" or "guest"
    const wire = JSON.stringify(r.body);
    expect(wire).not.toContain(student.id);
    expect(wire).not.toContain('fp-q');
  });

  it('pages by cursor with no gaps or repeats', async () => {
    const limits = freshLimits();
    const nums = [...PLAIN, 19, 20, 21].slice(0, 21);
    for (const [i, n] of nums.entries())
      await send(asGuest(`fp-p${i}`, `ip-p${i}`), n, 'TYPO', undefined, limits);
    const first = await listReportGroups(prisma, staff.ADMIN);
    if (first.status !== 200) throw new Error('unexpected');
    expect(first.body.groups).toHaveLength(20);
    expect(first.body.nextCursor).not.toBeNull();
    const second = await listReportGroups(prisma, staff.ADMIN, {
      cursor: first.body.nextCursor ?? undefined,
    });
    if (second.status !== 200) throw new Error('unexpected');
    expect(second.body.groups).toHaveLength(1);
    expect(second.body.nextCursor).toBeNull();
    const all = [...first.body.groups, ...second.body.groups].map((g) => g.publicCode);
    expect(new Set(all).size).toBe(21);
  });
});

describe('resolving (C.8, OV-34)', () => {
  it('FIXED closes every live report on the question, records the current version, and the reporter sees it', async () => {
    const limits = freshLimits();
    await send(asUser(student), 18, 'WRONG_ANSWER', undefined, limits);
    await send(asUser(other), 18, 'TYPO', undefined, limits);
    await send(asGuest('fp-f'), 18, 'TYPO', undefined, limits);
    await send(asUser(student), 2, 'TYPO', undefined, limits); // another question: untouched
    await markInReview(prisma, actor(staff.CONTENT_EDITOR), { publicCode: mcqCode(18) });
    const out = await resolveReports(prisma, actor(staff.CONTENT_EDITOR), {
      publicCode: mcqCode(18),
      outcome: 'FIXED',
      note: 'উত্তর ঠিক করা হয়েছে',
    });
    expect(out).toEqual({ ok: true, closed: 3 });
    const q = await prisma.question.findUniqueOrThrow({ where: { publicCode: mcqCode(18) } });
    const rows = await prisma.mistakeReport.findMany({ where: { questionId: q.id } });
    for (const r of rows)
      expect(r).toMatchObject({
        status: 'FIXED',
        resolvedById: staff.CONTENT_EDITOR.id,
        resolutionNote: 'উত্তর ঠিক করা হয়েছে',
        fixedInVersionId: q.currentVersionId,
      });
    expect(rows.every((r) => r.resolvedAt !== null)).toBe(true);
    expect(
      (
        await prisma.mistakeReport.findFirstOrThrow({
          where: { question: { publicCode: mcqCode(2) } },
        })
      ).status,
    ).toBe('OPEN');

    const mine = await listMyReports(prisma, student);
    if (mine.status !== 200) throw new Error('unexpected');
    const fixed = mine.body.items.find((i) => i.publicCode === mcqCode(18));
    expect(fixed).toMatchObject({
      status: 'FIXED',
      resolutionNote: 'উত্তর ঠিক করা হয়েছে',
      category: 'WRONG_ANSWER',
    });
    expect(fixed?.excerpt).toBeTruthy();
    expect(mine.body.items.find((i) => i.publicCode === mcqCode(2))?.status).toBe('OPEN');
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'report.resolve', entityId: q.id },
    });
    expect(audit).toMatchObject({ entityType: 'Question', actorId: staff.CONTENT_EDITOR.id });
    expect(
      await resolveReports(prisma, actor(staff.CONTENT_EDITOR), {
        publicCode: mcqCode(18),
        outcome: 'FIXED',
      }),
    ).toEqual({ ok: false, error: 'nothing_open' });
  });

  it('Not a mistake and Duplicate need a reason, which the reporter sees; the queue no longer lists the question', async () => {
    expect(resolveInput.safeParse({ publicCode: mcqCode(19), outcome: 'REJECTED' }).success).toBe(
      false,
    );
    expect(
      resolveInput.safeParse({ publicCode: mcqCode(19), outcome: 'DUPLICATE', note: '   ' })
        .success,
    ).toBe(false);
    expect(resolveInput.safeParse({ publicCode: mcqCode(19), outcome: 'FIXED' }).success).toBe(
      true,
    );
    await send(asUser(student), 19, 'WRONG_ANSWER');
    await send(asUser(student), 20, 'DUPLICATE');
    await resolveReports(prisma, actor(staff.CONTENT_ADMIN), {
      publicCode: mcqCode(19),
      outcome: 'REJECTED',
      note: 'উত্তর ঠিকই আছে',
    });
    await resolveReports(prisma, actor(staff.CONTENT_ADMIN), {
      publicCode: mcqCode(20),
      outcome: 'DUPLICATE',
      note: 'আগেই জানানো হয়েছে',
    });
    const mine = await listMyReports(prisma, student);
    if (mine.status !== 200) throw new Error('unexpected');
    expect(mine.body.items.map((i) => [i.status, i.resolutionNote]).sort()).toEqual([
      ['DUPLICATE', 'আগেই জানানো হয়েছে'],
      ['REJECTED', 'উত্তর ঠিকই আছে'],
    ]);
    const q = await listReportGroups(prisma, staff.CONTENT_ADMIN);
    expect(q.status === 200 && q.body.groups).toEqual([]);
  });
});

describe('My reports (STU-13)', () => {
  it('guest is 401; each student sees only their own reports, newest first, with cursor paging', async () => {
    expect(await listMyReports(prisma, null)).toMatchObject({ status: 401 });
    const limits = freshLimits();
    for (const n of [1, 2, 3]) {
      await send(asUser(student), n, 'TYPO', undefined, limits);
      await new Promise((r) => setTimeout(r, 5));
    }
    await send(asUser(other), 4, 'TYPO', undefined, limits);
    const page1 = await listMyReports(prisma, student, { take: 2 });
    if (page1.status !== 200) throw new Error('unexpected');
    expect(page1.body.items.map((i) => i.publicCode)).toEqual([mcqCode(3), mcqCode(2)]);
    const page2 = await listMyReports(prisma, student, {
      take: 2,
      cursor: page1.body.nextCursor ?? undefined,
    });
    if (page2.status !== 200) throw new Error('unexpected');
    expect(page2.body.items.map((i) => i.publicCode)).toEqual([mcqCode(1)]);
    expect(page2.body.nextCursor).toBeNull();
    const theirs = await listMyReports(prisma, other);
    expect(theirs.status === 200 && theirs.body.items.map((i) => i.publicCode)).toEqual([
      mcqCode(4),
    ]);
  });
});

describe('OV-35 hide for a copyright concern (C.8, D.3.7)', () => {
  it('moves the question to HIDDEN_PENDING_REVIEW, out of search and the public page, refreshes the search row, audits, keeps reports open', async () => {
    const code = mcqCode(21);
    await send(asUser(student), 21, 'COPYRIGHT', 'প্রকাশিত বই থেকে নেওয়া');
    const found = async () => {
      const r = await searchQuestions(
        prisma,
        { subject: 'physics', chapter: 'c1', paper: 'p1' },
        null,
      );
      if (r.status !== 200) throw new Error('unexpected');
      return r.body.items.map((i) => i.publicCode);
    };
    expect(await found()).toContain(code);
    expect(await loadQuestionPage(prisma, code)).not.toBeNull();

    const out = await hideQuestionForCopyright(prisma, actor(staff.ADMIN), {
      publicCode: code,
      note: 'কপিরাইট অভিযোগ',
    });
    expect(out.ok).toBe(true);
    const q = await prisma.question.findUniqueOrThrow({
      where: { publicCode: code },
      include: { search: true },
    });
    expect(q.status).toBe('HIDDEN_PENDING_REVIEW');
    expect(q.search?.isPublic).toBe(false); // refreshed in the same transaction
    expect(await found()).not.toContain(code);
    expect(await loadQuestionPage(prisma, code)).toBeNull();
    expect((await send(asUser(other), 21)).status).toBe(404); // cannot be reported while hidden

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'question.hide', entityId: q.id },
    });
    expect(audit).toMatchObject({ actorId: staff.ADMIN.id, entityType: 'Question' });
    expect(audit.after).toMatchObject({ status: 'HIDDEN_PENDING_REVIEW', reason: 'copyright' });
    expect(
      (await prisma.mistakeReport.findFirstOrThrow({ where: { questionId: q.id } })).status,
    ).toBe('OPEN');

    // the reporter's history no longer shows the hidden question's content or a link to it
    const mine = await listMyReports(prisma, student);
    expect(mine.status === 200 && mine.body.items[0]).toMatchObject({
      publicCode: null,
      excerpt: null,
      status: 'OPEN',
    });
    // the queue still lists it so staff can finish the review
    const queue = await listReportGroups(prisma, staff.ADMIN);
    expect(queue.status === 200 && queue.body.groups[0]).toMatchObject({
      publicCode: code,
      questionStatus: 'HIDDEN_PENDING_REVIEW',
    });
  });

  it('hiding twice, an unknown code or a draft is refused without a second audit row', async () => {
    expect(
      (await hideQuestionForCopyright(prisma, actor(staff.ADMIN), { publicCode: mcqCode(25) })).ok,
    ).toBe(true);
    expect(
      await hideQuestionForCopyright(prisma, actor(staff.ADMIN), { publicCode: mcqCode(25) }),
    ).toEqual({ ok: false, error: 'not_published' });
    expect(
      await hideQuestionForCopyright(prisma, actor(staff.ADMIN), { publicCode: 'Q000000' }),
    ).toEqual({ ok: false, error: 'not_found' });
    expect(
      await prisma.auditLog.count({ where: { action: 'question.hide', entityId: await idOf(25) } }),
    ).toBe(1);
  });
});
