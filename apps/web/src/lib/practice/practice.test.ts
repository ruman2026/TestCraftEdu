import { describe, expect, it } from 'vitest';
import {
  gradeAnswer,
  practiceCheckInput,
  practiceCheckSchema,
  type PracticeKeyRow,
} from '@/dto/student/practice-check';
import { percent, practiceHubSchema } from '@/dto/student/practice-hub';
import {
  parsePracticeQuery,
  practiceHref,
  practiceSessionSchema,
  sourceHref,
} from '@/dto/student/practice-session';
import { newSeed, pickSession, type PoolRow } from './order';
import { checkOutcome, sessionOutcome, sessionScore } from './outcome';

// Pure parts of P2-S2 Practice (PRD C.4, D.3.8, K.3, L.2): session cutting, URL source parsing, grading, response
// handling. The database side (writes, limits, 409s, ordering) is in check.int.test.ts.

const row = (id: string, unitKey = id, stimulusOrder: number | null = null): PoolRow => ({
  id,
  unitKey,
  stimulusOrder,
});

describe('pickSession (passage blocks stay whole, D.3.8)', () => {
  it('takes units in order up to the size', () => {
    expect(pickSession([row('a'), row('b'), row('c')], 2, false)).toEqual(['a', 'b']);
  });

  it('skips a passage block that would overflow and fills with later singles', () => {
    const rows = [row('a'), row('p2', 'P', 2), row('p1', 'P', 1), row('p3', 'P', 3), row('b')];
    expect(pickSession(rows, 3, false)).toEqual(['a', 'b']);
  });

  it('a block is ordered by stimulusOrder and never split', () => {
    const rows = [row('p2', 'P', 2), row('p1', 'P', 1), row('a')];
    expect(pickSession(rows, 3, false)).toEqual(['p1', 'p2', 'a']);
    expect(pickSession(rows, 2, false)).toEqual(['p1', 'p2']);
  });

  it('a block larger than the session is taken only as the first unit', () => {
    const big = [row('p1', 'P', 1), row('p2', 'P', 2), row('p3', 'P', 3)];
    expect(pickSession(big, 2, false)).toEqual(['p1', 'p2', 'p3']);
    expect(pickSession([row('a'), ...big], 2, false)).toEqual(['a']);
  });

  it('drops the last unit of a truncated pool (it may be incomplete)', () => {
    expect(pickSession([row('a'), row('p1', 'P', 1)], 5, true)).toEqual(['a']);
  });

  it('newSeed is 8 base36 characters and reproducible from its random source', () => {
    expect(newSeed(() => 0)).toBe('00000000');
    expect(newSeed()).toMatch(/^[a-z0-9]{8}$/);
  });
});

describe('practice session URL (STU-02 is rebuilt from its query)', () => {
  it('chapter, topic and paper sources round-trip through practiceHref', () => {
    const sources = [
      { source: 'chapter', subject: 'physics', paper: '1st-paper', chapter: 'vector' },
      { source: 'topic', subject: 'physics', paper: '1st-paper', chapter: 'vector', topic: 'dot' },
      {
        source: 'paper',
        body: 'dhaka',
        year: 2025,
        subject: 'physics',
        paper: '1st-paper',
        section: 'mcq',
      },
    ] as const;
    for (const s of sources) {
      const href = practiceHref(s, 'abc123');
      const params = Object.fromEntries(new URL(href, 'https://x').searchParams);
      expect(parsePracticeQuery(params)).toEqual({ source: s, seed: 'abc123' });
    }
  });

  it('rejects unknown keys, repeated keys, bad slugs and bad seeds', () => {
    const ok = { source: 'chapter', subject: 'physics', paper: 'p1', chapter: 'c1' };
    expect(parsePracticeQuery(ok)).toEqual({ source: ok, seed: null });
    expect(parsePracticeQuery({ ...ok, extra: '1' })).toBeNull();
    expect(parsePracticeQuery({ ...ok, chapter: ['a', 'b'] })).toBeNull();
    expect(parsePracticeQuery({ ...ok, chapter: 'Bad Slug' })).toBeNull();
    expect(parsePracticeQuery({ ...ok, seed: 'NOT-OK' })).toBeNull();
    expect(parsePracticeQuery({ ...ok, source: 'exam' })).toBeNull();
    expect(parsePracticeQuery({})).toBeNull();
  });

  it('"back" goes to the page the session came from', () => {
    expect(sourceHref({ source: 'chapter', subject: 's', paper: 'p', chapter: 'c' })).toBe(
      '/hsc/s/p/c',
    );
    expect(
      sourceHref({
        source: 'paper',
        body: 'dhaka',
        year: 2025,
        subject: 'physics',
        paper: '1st-paper',
        section: 'cq',
      }),
    ).toBe('/board/dhaka/2025/physics/1st-paper/cq');
  });
});

const keyRow = (
  over: Partial<NonNullable<PracticeKeyRow['currentVersion']>> = {},
): PracticeKeyRow => ({
  id: 'q1',
  publicCode: 'QABC123',
  type: 'MCQ',
  currentVersion: {
    id: 'v2',
    versionNo: 2,
    humanCheckedAt: new Date(),
    answerKey: { correctOptionId: 'o3' },
    explanation: null,
    options: [
      { id: 'o1', position: 1, explanation: null },
      { id: 'o2', position: 2, explanation: null },
      { id: 'o3', position: 3, explanation: { noteHtml: '<p>why</p>' } },
      { id: 'o4', position: 4, explanation: null },
    ],
    ...over,
  },
});

describe('gradeAnswer (positions resolve against the version the student saw)', () => {
  const ask = (selectedPosition: number, versionNo = 2) => ({
    publicCode: 'QABC123',
    versionNo,
    selectedPosition,
  });

  it('right and wrong answers, with the option id recorded', () => {
    expect(gradeAnswer(keyRow(), ask(3))).toEqual({
      ok: true,
      versionId: 'v2',
      selectedOptionId: 'o3',
      isCorrect: true,
    });
    expect(gradeAnswer(keyRow(), ask(1))).toMatchObject({
      ok: true,
      selectedOptionId: 'o1',
      isCorrect: false,
    });
  });

  it('a stale version is VERSION_CHANGED; an unknown position BAD_OPTION; no key NOT_FOUND', () => {
    expect(gradeAnswer(keyRow(), ask(1, 1))).toEqual({ ok: false, code: 'VERSION_CHANGED' });
    expect(gradeAnswer(keyRow(), ask(7))).toEqual({ ok: false, code: 'BAD_OPTION' });
    expect(gradeAnswer(keyRow({ answerKey: null }), ask(1))).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
  });

  it('the input is strict: no option ids, no extra fields', () => {
    expect(practiceCheckInput.safeParse(ask(1)).success).toBe(true);
    expect(practiceCheckInput.safeParse({ ...ask(1), optionId: 'o1' }).success).toBe(false);
    expect(practiceCheckInput.safeParse({ ...ask(1), selectedPosition: 0 }).success).toBe(false);
    expect(practiceCheckInput.safeParse({ ...ask(1), publicCode: 'x' }).success).toBe(false);
  });
});

const checked = {
  publicCode: 'QABC123',
  versionNo: 2,
  selectedPosition: 1,
  correctPosition: 3,
  isCorrect: false,
  explanation: null,
  optionNotes: [],
  aiAssisted: false,
};

describe('checkOutcome / sessionOutcome', () => {
  const asked = { publicCode: 'QABC123', versionNo: 2, selectedPosition: 1 };

  it('200 for the question asked is "checked"; a mismatched body is an error', () => {
    expect(checkOutcome(200, checked, asked)).toEqual({ kind: 'checked', data: checked });
    expect(checkOutcome(200, { ...checked, publicCode: 'QOTHER1' }, asked).kind).toBe('error');
    expect(checkOutcome(200, { ...checked, versionNo: 3 }, asked).kind).toBe('changed');
    expect(checkOutcome(200, { ...checked, extra: 1 }, asked).kind).toBe('error');
  });

  it('409 IN_EXAM, 409 VERSION_CHANGED, 429 guest limit vs rate limit, anything else', () => {
    expect(checkOutcome(409, { code: 'IN_EXAM' }, asked).kind).toBe('in-exam');
    expect(checkOutcome(409, { code: 'VERSION_CHANGED' }, asked).kind).toBe('changed');
    expect(checkOutcome(429, { code: 'GUEST_LIMIT_REACHED' }, asked).kind).toBe('guest-limit');
    expect(checkOutcome(429, { code: 'RATE_LIMITED' }, asked).kind).toBe('rate-limited');
    expect(checkOutcome(500, null, asked).kind).toBe('error');
  });

  it('session: ready, empty, not found, guest limit, error with reference', () => {
    const body = {
      heading: {
        kind: 'chapter',
        subject: { slug: 's', nameBn: 'স' },
        paper: { slug: 'p', nameBn: 'প' },
        chapter: { slug: 'c', nameBn: 'অ' },
        topic: null,
      },
      seed: 'abc',
      items: [],
    };
    expect(practiceSessionSchema.safeParse(body).success).toBe(true);
    expect(sessionOutcome(200, body, 'r1').kind).toBe('empty');
    expect(sessionOutcome(200, { ...body, extra: true }, 'r1')).toEqual({
      kind: 'error',
      referenceId: 'r1',
    });
    expect(sessionOutcome(404, { code: 'NOT_FOUND' }, 'r1').kind).toBe('not-found');
    expect(sessionOutcome(429, { code: 'GUEST_LIMIT_REACHED' }, 'r1').kind).toBe('guest-limit');
    expect(sessionOutcome(429, { code: 'RATE_LIMITED' }, 'r1').kind).toBe('rate-limited');
    expect(sessionOutcome(502, null, 'r2')).toEqual({ kind: 'error', referenceId: 'r2' });
  });

  it('sessionScore counts checked and correct', () => {
    const m = new Map([
      ['a', checked],
      ['b', { ...checked, isCorrect: true }],
    ]);
    expect(sessionScore(m)).toEqual({ checked: 2, correct: 1 });
  });

  it('the check response schema is strict (nothing else can ride along)', () => {
    expect(practiceCheckSchema.safeParse({ ...checked, correctOptionId: 'o3' }).success).toBe(
      false,
    );
  });
});

describe('STU-01 hub DTO', () => {
  it('percent is whole, capped at 100, 0 for an empty chapter', () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(5, 4)).toBe(100);
    expect(percent(0, 0)).toBe(0);
  });

  it('is strict: no ids or question content', () => {
    const ch = { slug: 'c', chapterNo: 1, nameBn: 'অ', questionCount: 1, completion: null };
    const ok = {
      signedIn: false,
      subjects: [
        {
          slug: 's',
          nameBn: 'স',
          questionCount: 1,
          completion: null,
          papers: [{ slug: 'p', nameBn: 'প', isSingle: false, chapters: [ch] }],
        },
      ],
    };
    expect(practiceHubSchema.safeParse(ok).success).toBe(true);
    const leak = structuredClone(ok);
    (leak.subjects[0]!.papers[0]!.chapters[0] as Record<string, unknown>).id = 'uuid';
    expect(practiceHubSchema.safeParse(leak).success).toBe(false);
  });
});
