import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma, wipe } from '@/lib/imports/test-support';
import {
  listBoardPapers,
  listBoardSubjects,
  listBoardYears,
  listBoards,
  listHscChapters,
  listHscPapers,
  listHscSubjects,
  listHscTopics,
  loadBoardPaperPage,
  loadChapterQuestions,
  loadPublicQuestion,
} from './public-browse';
import {
  BLOCK,
  DRAFT,
  EXAM_ONLY,
  LAST,
  MARK,
  PUBLIC_MCQ,
  SAMPLE,
  buildPublicWorld,
} from './public-test-world';

// PRD B.2 P2-S1, C.2, C.3, D.3.1, L.3, N.7 (data layer): the public read side against real PostgreSQL.
let mcqCode: (n: number) => string;
let cqCode: string;

beforeAll(async () => {
  ({ mcqCode, cqCode } = await buildPublicWorld());
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

const board = {
  bodySlug: 'dhaka',
  year: 2025,
  subjectSlug: 'physics',
  paperSlug: 'p1',
  section: 'MCQ' as const,
};
const hidden = () => [DRAFT, SAMPLE, EXAM_ONLY].map(mcqCode);

describe('board flow', () => {
  it('lists the board, its year and subject (paper counts: MCQ + CQ = one paper) and per-section public counts', async () => {
    expect((await listBoards(prisma)).items.map((b) => b.slug)).toEqual(['dhaka']);
    expect((await listBoardYears(prisma, 'dhaka'))?.items).toEqual([{ year: 2025, paperCount: 1 }]);
    const subjects = await listBoardSubjects(prisma, 'dhaka', 2025);
    expect(subjects?.items.map((s) => [s.slug, s.paperCount])).toEqual([['physics', 1]]);
    const papers = await listBoardPapers(prisma, 'dhaka', 2025, 'physics');
    expect(papers?.items.map((p) => [p.slug, p.sections])).toEqual([
      [
        'p1',
        [
          { section: 'MCQ', count: PUBLIC_MCQ.length },
          { section: 'CQ', count: 1 },
        ],
      ],
    ]);
    expect(await listBoardYears(prisma, 'nope')).toBeNull();
  });

  it('returns the paper in printed order, never splits a passage block, and clamps the page size to 20', async () => {
    const first = await loadBoardPaperPage(prisma, { ...board, limit: 500 });
    expect(first).not.toBeNull();
    // 20 per page, extended to the end of the block that straddles the boundary (sortKey 19, 20, 21).
    expect(first?.items.map((i) => i.sortKey)).toEqual([...Array(21)].map((_, i) => i + 1));
    expect(first?.availableCount).toBe(PUBLIC_MCQ.length);
    expect(first?.expectedCount).toBeNull();
    expect(first?.nextCursor).not.toBeNull();
    const second = await loadBoardPaperPage(prisma, {
      ...board,
      cursor: first?.nextCursor as string,
    });
    expect(second?.items.map((i) => i.question.publicCode)).toEqual([mcqCode(LAST)]);
    expect(second?.nextCursor).toBeNull();
  });

  it('keeps a block whole at every page size', async () => {
    const blockCodes = BLOCK.map(mcqCode);
    for (const limit of [1, 2, 3, 5, 18, 19, 20]) {
      const seen: string[] = [];
      let cursor: string | undefined;
      for (let guard = 0; guard < 40; guard++) {
        const p = await loadBoardPaperPage(prisma, { ...board, limit, cursor });
        const codes = p?.items.map((i) => i.question.publicCode) ?? [];
        const inBlock = codes.filter((c) => blockCodes.includes(c));
        expect(inBlock.length === 0 || inBlock.length === blockCodes.length, `limit ${limit}`).toBe(
          true,
        );
        seen.push(...codes);
        cursor = p?.nextCursor ?? undefined;
        if (!cursor) break;
      }
      expect(seen, `limit ${limit}`).toEqual(PUBLIC_MCQ.map(mcqCode));
    }
  });

  it('shows the passage from the version snapshot on each block member', async () => {
    const p = await loadBoardPaperPage(prisma, board);
    const members =
      p?.items.filter((i) => BLOCK.map(mcqCode).includes(i.question.publicCode)) ?? [];
    expect(members).toHaveLength(3);
    for (const m of members) expect(m.question.stimulus?.bodyHtml).toContain('উদ্দীপক');
    expect(new Set(members.map((m) => m.question.stimulus?.id)).size).toBe(1);
  });

  it('excludes draft, sample and examOnly questions and rejects unknown papers and bad cursors', async () => {
    const all = JSON.stringify(await loadBoardPaperPage(prisma, { ...board, limit: 20 }));
    for (const c of hidden()) expect(all).not.toContain(c);
    expect(await loadBoardPaperPage(prisma, { ...board, paperSlug: 'zzz' })).toBeNull();
    expect(await loadBoardPaperPage(prisma, { ...board, cursor: 'garbage' })).toBeNull();
    expect(await loadBoardPaperPage(prisma, { ...board, bodySlug: 'rajshahi' })).toBeNull();
  });

  it('serves the CQ section with sub-question prompts only', async () => {
    const p = await loadBoardPaperPage(prisma, { ...board, section: 'CQ' });
    expect(p?.items).toHaveLength(1);
    expect(p?.items[0]?.question.subQuestions.map((s) => s.label)).toEqual([
      'KA',
      'KHA',
      'GA',
      'GHA',
    ]);
  });

  it('hides a board whose only questions are no longer public', async () => {
    await prisma.question.updateMany({ data: { status: 'HIDDEN_PENDING_REVIEW' } });
    expect((await listBoards(prisma)).items).toEqual([]);
    expect(await loadBoardPaperPage(prisma, board)).toBeNull();
    // Restore: everything back to PUBLISHED except the question that is a draft in the world.
    await prisma.question.updateMany({ data: { status: 'PUBLISHED' } });
    await prisma.question.update({
      where: { publicCode: mcqCode(DRAFT) },
      data: { status: 'DRAFT' },
    });
  });
});

describe('HSC academic flow', () => {
  const publicCount = PUBLIC_MCQ.length + 1; // + the CQ

  it('lists subject, paper, chapters (an empty chapter stays listed) and topics with published counts', async () => {
    expect((await listHscSubjects(prisma)).items.map((s) => [s.slug, s.questionCount])).toEqual([
      ['physics', publicCount],
    ]);
    expect(
      (await listHscPapers(prisma, 'physics'))?.items.map((p) => [p.slug, p.questionCount]),
    ).toEqual([['p1', publicCount]]);
    const chapters = await listHscChapters(prisma, 'physics', 'p1');
    expect(chapters?.items.map((c) => [c.slug, c.questionCount])).toEqual([
      ['c1', publicCount],
      ['c2', 0],
    ]);
    const topics = await listHscTopics(prisma, 'physics', 'p1', 'c1');
    expect(topics?.items.map((t) => [t.slug, t.questionCount])).toEqual([
      ['kinetic-energy', publicCount],
    ]);
    expect(await listHscPapers(prisma, 'nope')).toBeNull();
    expect(await listHscChapters(prisma, 'physics', 'zzz')).toBeNull();
  });

  it('pages chapter questions by keyset, once each, without the hidden ones and without splitting a block', async () => {
    const blockCodes = BLOCK.map(mcqCode);
    const want = [...PUBLIC_MCQ.map(mcqCode), cqCode].sort();
    for (const limit of [1, 2, 4, 7, 20]) {
      const seen: string[] = [];
      let cursor: string | undefined;
      for (let guard = 0; guard < 60; guard++) {
        const p = await loadChapterQuestions(prisma, {
          subjectSlug: 'physics',
          paperSlug: 'p1',
          chapterSlug: 'c1',
          limit,
          cursor,
        });
        expect(p).not.toBeNull();
        const codes = p?.items.map((q) => q.publicCode) ?? [];
        const inBlock = codes.filter((c) => blockCodes.includes(c));
        expect(inBlock.length === 0 || inBlock.length === 3, `limit ${limit}`).toBe(true);
        seen.push(...codes);
        cursor = p?.nextCursor ?? undefined;
        if (!cursor) break;
      }
      expect([...seen].sort(), `limit ${limit}`).toEqual(want);
    }
    const topic = await loadChapterQuestions(prisma, {
      subjectSlug: 'physics',
      paperSlug: 'p1',
      chapterSlug: 'c1',
      topicSlug: 'kinetic-energy',
      limit: 20,
    });
    expect(topic?.items.length).toBeGreaterThan(0);
    expect(
      await loadChapterQuestions(prisma, {
        subjectSlug: 'physics',
        paperSlug: 'p1',
        chapterSlug: 'c2',
      }),
    ).toEqual({ items: [], nextCursor: null });
    expect(
      await loadChapterQuestions(prisma, {
        subjectSlug: 'physics',
        paperSlug: 'p1',
        chapterSlug: 'nope',
      }),
    ).toBeNull();
    expect(
      await loadChapterQuestions(prisma, {
        subjectSlug: 'physics',
        paperSlug: 'p1',
        chapterSlug: 'c1',
        cursor: 'x',
      }),
    ).toBeNull();
  });

  it('hides an archived chapter', async () => {
    await prisma.chapter.updateMany({ where: { slug: 'c2' }, data: { status: 'ARCHIVED' } });
    expect((await listHscChapters(prisma, 'physics', 'p1'))?.items.map((c) => c.slug)).toEqual([
      'c1',
    ]);
    await prisma.chapter.updateMany({ where: { slug: 'c2' }, data: { status: 'ACTIVE' } });
  });
});

describe('single question (/q/[publicCode])', () => {
  it('returns stem, options, appearances and passage siblings', async () => {
    const page = await loadPublicQuestion(prisma, mcqCode(BLOCK[1] as number));
    expect(page?.question.options).toHaveLength(4);
    expect(page?.question.stimulus).not.toBeNull();
    expect(page?.stimulusSiblings.map((s) => s.publicCode)).toEqual([mcqCode(19), mcqCode(21)]);
    expect(
      page?.appearances.map((a) => [a.bodySlug, a.year, a.section, a.questionNumberLabel]),
    ).toEqual([['dhaka', 2025, 'MCQ', '20']]);
    expect(page?.chapter?.chapterSlug).toBe('c1');
  });

  it('is null for draft, sample, examOnly and unknown codes', async () => {
    for (const c of [...hidden(), 'QZZZZZZ'])
      expect(await loadPublicQuestion(prisma, c), c).toBeNull();
  });
});

describe('N.7 data layer: no answer-bearing field or string in any public output', () => {
  const KEYS = /correct|isCorrect|answer|explanation|note|reasoning|concept|misconception/i;
  const walk = (v: unknown, path: string[], bad: string[]) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, String(i)], bad));
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) {
        if (KEYS.test(k)) bad.push([...path, k].join('.'));
        walk(x, [...path, k], bad);
      }
  };

  it('serialized browse and question output holds no answer key name and no explanation, note or CQ answer text', async () => {
    const outputs: unknown[] = [
      await listBoards(prisma),
      await listBoardSubjects(prisma, 'dhaka', 2025),
      await loadBoardPaperPage(prisma, board),
      await loadBoardPaperPage(prisma, { ...board, section: 'CQ' }),
      await loadChapterQuestions(prisma, {
        subjectSlug: 'physics',
        paperSlug: 'p1',
        chapterSlug: 'c1',
        limit: 20,
      }),
      await loadPublicQuestion(prisma, mcqCode(1)),
      await loadPublicQuestion(prisma, cqCode),
    ];
    const bad: string[] = [];
    for (const o of outputs) {
      walk(o, [], bad);
      expect(JSON.stringify(o)).not.toContain(MARK);
    }
    expect(bad).toEqual([]);
  });
});
