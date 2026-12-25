import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { BLOCK, buildPublicWorld } from '@/lib/public-test-world';
import { loadMe, loadSubjectProgress } from './dashboard';
import { addDays, dhakaKey } from './streak';

// STU-09 / STU-10 (PRD C.10, P2-S7) against real PostgreSQL: the weak-chapter threshold (< 60% with >= 10 answers),
// examOnly / sample / draft exclusion from progress counts, the one-miss-per-14-days streak freeze, and 401/403.
// The public world has the public MCQs and one CQ in physics / p1 / c1, a draft (22), a sample (23), an exam-only (24).

let mcqCode: (n: number) => string;
let student: AuthUser;
let publicTotal: number;
const NOW = new Date('2026-06-15T10:00:00.000Z'); // 16:00 in Dhaka, 2026-06-15

beforeAll(async () => {
  ({ mcqCode } = await buildPublicWorld());
  void BLOCK;
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  publicTotal = await prisma.question.count({
    where: { ...PUBLIC_QUESTION_WHERE, mappings: { some: {} } },
  });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.userQuestionState.deleteMany();
  await prisma.dailyActivity.deleteMany();
  await prisma.attemptItem.deleteMany();
});

const qid = async (n: number) =>
  (await prisma.question.findFirstOrThrow({ where: { publicCode: mcqCode(n) } })).id;

/** One UserQuestionState row, as practice and exams leave it. */
async function state(n: number, attempts: number, correctCount: number) {
  await prisma.userQuestionState.create({
    data: {
      userId: student.id,
      questionId: await qid(n),
      firstSeenAt: NOW,
      lastAnsweredAt: NOW,
      attempts,
      correctCount,
    },
  });
}

const me = async () => {
  const out = await loadMe(prisma, student, NOW);
  if (out.status !== 200) throw new Error(`loadMe ${out.status}`);
  return out.body;
};

describe('weak chapters (C.10: accuracy < 60% with >= 10 answers)', () => {
  it('9 answers are never enough, however wrong', async () => {
    await state(1, 9, 0);
    expect((await me()).weak).toEqual([]);
  });

  it('10 answers at 50% is weak, with the chapter practice link', async () => {
    await state(1, 6, 3);
    await state(2, 4, 2); // 10 answers, 5 correct across the chapter
    const w = (await me()).weak;
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ accuracy: 50, answers: 10 });
    expect(w[0]?.href).toContain('/practice/session');
  });

  it('exactly 60% is not weak, and 59.6% is weak but never shows as 60', async () => {
    await state(1, 10, 6);
    expect((await me()).weak).toEqual([]);
    await prisma.userQuestionState.deleteMany();
    await state(1, 250, 149); // 59.6%
    const w = (await me()).weak;
    expect(w).toHaveLength(1);
    expect(w[0]?.accuracy).toBe(59);
  });

  it('a new student sees no weak chapters and 0% bars', async () => {
    const b = await me();
    expect(b.weak).toEqual([]);
    expect(b.subjects[0]).toMatchObject({ answered: 0, percent: 0 });
    expect(b.plan).toMatchObject({ code: 'STUDENT_FREE', isFree: true, endsAt: null });
  });
});

describe('progress counts exclude non-public questions', () => {
  it('examOnly, sample and draft questions are not in the total or the answered share', async () => {
    const before = (await me()).subjects[0];
    expect(before?.total).toBe(publicTotal);
    await state(1, 1, 1);
    await state(22, 5, 0); // draft
    await state(23, 5, 0); // sample
    await state(24, 12, 0); // exam-only
    const after = (await me()).subjects[0];
    expect(after?.total).toBe(publicTotal);
    expect(after?.answered).toBe(1);
    // and their wrong answers do not make a weak chapter either
    expect((await me()).weak).toEqual([]);
  });

  it('STU-10 gives the same numbers per chapter, with the weak flag', async () => {
    await state(1, 12, 3);
    const out = await loadSubjectProgress(prisma, student, 'physics');
    if (out.status !== 200) throw new Error('progress');
    const ch = out.body.papers.flatMap((p) => p.chapters).find((c) => c.total > 0);
    expect(ch).toMatchObject({ answered: 1, answers: 12, accuracy: 25, weak: true });
    expect(ch?.total).toBe(publicTotal);
    expect(out.body.answeredTotal).toBe(1);
  });

  it('an unknown subject is 404', async () => {
    expect((await loadSubjectProgress(prisma, student, 'no-such-subject')).status).toBe(404);
  });
});

describe('streak with the automatic freeze (C.10)', () => {
  const today = dhakaKey(NOW);
  const met = (offsets: number[]) =>
    prisma.dailyActivity.createMany({
      data: offsets.map((o) => ({
        userId: student.id,
        day: new Date(`${addDays(today, o)}T00:00:00Z`),
        answered: 30,
        goalMet: true,
      })),
    });

  it('one missed day is forgiven and the freeze is then used up', async () => {
    await met([-1, -3, -4]); // -2 missed
    const s = (await me()).streak;
    expect(s).toEqual({ days: 3, freezeAvailable: false });
  });

  it('two misses within 14 days end the streak', async () => {
    await met([-1, -3, -5]); // -2 and -4 missed
    expect((await me()).streak.days).toBe(2);
  });

  it('a second miss 14+ days after the first is forgiven again', async () => {
    await met([-1, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13, -14, -15, -16, -18]); // misses at -2 and -17
    expect((await me()).streak.days).toBe(16);
  });

  it('today not yet met is not a miss', async () => {
    await met([-1, -2]);
    expect((await me()).streak).toMatchObject({ days: 2, freezeAvailable: true });
  });
});

describe('authorization', () => {
  it('a guest is 401 on both', async () => {
    expect((await loadMe(prisma, null, NOW)).status).toBe(401);
    expect((await loadSubjectProgress(prisma, null, 'physics')).status).toBe(401);
  });

  it('a suspended user is treated as signed out (401) on both; 403 is unreachable for practice.use', async () => {
    const s: AuthUser = { ...student, status: 'SUSPENDED' };
    expect((await loadMe(prisma, s, NOW)).status).toBe(401);
    expect((await loadSubjectProgress(prisma, s, 'physics')).status).toBe(401);
  });

  it('reads only the signed-in student: another student sees none of this', async () => {
    await state(1, 12, 3);
    const other = await makeUser(prisma, { roles: ['STUDENT'] });
    const o = await loadMe(prisma, other, NOW);
    if (o.status !== 200) throw new Error('other');
    expect(o.body.weak).toEqual([]);
    expect(o.body.subjects[0]?.answered).toBe(0);
  });
});
