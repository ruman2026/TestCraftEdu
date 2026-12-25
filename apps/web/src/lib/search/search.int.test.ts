import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import {
  appearance,
  cq,
  file,
  importFile,
  mapping,
  mcq,
  prisma,
  resetWorld,
  wipe,
} from '@/lib/imports/test-support';
import { parseSearchParams } from '@/dto/public/search';
import { checkPracticeAnswer } from '@/lib/practice/check';
import { loadSearchFacets } from '@/lib/public-browse';
import { searchQuestions } from './search';

// PRD C.5, L.3, L.8, N.4.1 #7, N.7: search against real PostgreSQL, rows built by the real import pipeline (so the
// QuestionSearch rows are what refreshQuestionSearch writes). Every answer-bearing string carries "GOLD-".

const MARK = 'GOLD-';
const C2 = { subject: 'PHY', paper: 1, chapter: 2, primary: true };
const rich = { tier: 1, concept: `${MARK}CONCEPT`, origin: 'HUMAN' };
const pub = (n: number, stem: string, over: Record<string, unknown> = {}) =>
  mcq(n, {
    stem,
    publish: true,
    mappings: [mapping],
    appearances: [appearance(n)],
    explanation: rich,
    ...over,
  });

const STEMS: Record<number, string> = {
  1: 'নিউটনের দ্বিতীয় সূত্র থেকে বল নির্ণয় করো, যেখানে ভর ৫ কেজি।',
  2: 'Newton first law: a body stays at rest unless a net force acts on it.',
  3: 'নিউটন বা Newton: একই বিজ্ঞানীর নাম দুই লিপিতে লেখা হলো।',
  4: '১ম সূত্র অনুযায়ী জড়তার ধারণা ব্যাখ্যা করো।',
  5: 'তাপ গতিবিদ্যার প্রথম সূত্রটি লেখো।',
  6: 'একটি দ্রবণের pH মান ৭ হলে দ্রবণটি কেমন?',
  7: 'নিউটনের সূত্র: শুধু পরীক্ষার গোপন প্রশ্ন।',
  8: 'নিউটনের সূত্র: নমুনা প্রশ্ন।',
  9: 'নিউটনের সূত্র: খসড়া প্রশ্ন।',
  10: 'বল ও গতির সম্পর্ক দ্বিতীয় অধ্যায়ে।',
};
const FILLERS = Array.from({ length: 25 }, (_, i) => 20 + i);

let student: AuthUser;
let code: (n: number) => string;
let cqCode: string;

beforeAll(async () => {
  await resetWorld();
  const r = await importFile(
    file([
      pub(1, STEMS[1]!, { appearances: [appearance(1, { year: 2024 })] }),
      pub(2, STEMS[2]!, { language: 'EN' }),
      pub(3, STEMS[3]!),
      pub(4, STEMS[4]!, { appearances: [] }),
      pub(5, STEMS[5]!),
      pub(6, STEMS[6]!),
      pub(7, STEMS[7]!, { examOnly: true }),
      pub(8, STEMS[8]!, { isSample: true }),
      pub(9, STEMS[9]!, { publish: false }),
      pub(10, STEMS[10]!, { mappings: [C2] }),
      ...FILLERS.map((n) => pub(n, `বলবিদ্যার অনুশীলনী প্রশ্ন নম্বর ${n}`)),
      cq(1, {
        stem: 'নিউটনের সূত্র নিয়ে একটি সৃজনশীল উদ্দীপক।',
        publish: true,
        mappings: [mapping],
        appearances: [appearance(1, { section: 'CQ' })],
        subQuestions: ['KA', 'KHA', 'GA', 'GHA'].map((label, i) => ({
          label,
          prompt: 'প্রশ্ন',
          marks: i + 1,
          answer: { text: `${MARK}CQ-${label}`, origin: 'HUMAN' },
        })),
      }),
    ]),
  );
  if (r.batch.status !== 'COMMITTED') {
    const bad = await prisma.importRow.findMany({
      where: { batchId: r.batchId, action: 'ERROR' },
      select: { rowIndex: true, messages: true },
    });
    throw new Error(`import ${r.batch.status}: ${JSON.stringify(bad)}`);
  }
  const rows = await prisma.question.findMany({ select: { importKey: true, publicCode: true } });
  const byKey = new Map(rows.map((x) => [x.importKey, x.publicCode]));
  code = (n) => byKey.get(`hsc-phy1-dha2025-mcq-${String(n).padStart(2, '0')}`) as string;
  cqCode = byKey.get('hsc-phy1-dha2025-cq-01') as string;
  student = await makeUser(prisma, { roles: ['STUDENT'] });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.appSetting.deleteMany();
});

async function search(raw: Record<string, string>, user: AuthUser | null = null) {
  const p = parseSearchParams(raw);
  if (!p) throw new Error(`bad params ${JSON.stringify(raw)}`);
  return searchQuestions(prisma, p, user);
}
async function codes(raw: Record<string, string>, user: AuthUser | null = null) {
  const r = await search(raw, user);
  if (r.status !== 200) throw new Error(`status ${r.status} ${'code' in r ? r.code : ''}`);
  return r.body.items.map((i) => i.publicCode);
}

describe('matching (C.5, L.8, N.4.1 #7)', () => {
  it('"নিউটনের সূত্র" finds the stem containing it in the top 5', async () => {
    expect((await codes({ q: 'নিউটনের সূত্র' })).slice(0, 5)).toContain(code(1));
  });

  it('a 3-word query finds a long stem by word similarity', async () => {
    expect(await codes({ q: 'দ্বিতীয় সূত্র বল' })).toContain(code(1));
  });

  it('Latin case, Bengali digits and the two scripts', async () => {
    const upper = await codes({ q: 'NEWTON' });
    expect(upper).toEqual(await codes({ q: 'newton' }));
    expect(upper).toEqual(expect.arrayContaining([code(2), code(3)]));
    expect(await codes({ q: 'নিউটন' })).toContain(code(3)); // the mixed-script stem is found from either script
    const bn = await codes({ q: '১ম সূত্র' });
    expect(bn).toContain(code(4));
    expect(await codes({ q: '1ম সূত্র' })).toEqual(bn);
  });

  it('2–3 character queries use the substring fallback (বল, তাপ, pH), 2 characters inside a subject', async () => {
    expect(await codes({ q: 'তাপ' })).toContain(code(5));
    expect(await codes({ q: 'pH', subject: 'physics' })).toEqual([code(6)]);
    expect(await codes({ q: 'PH', subject: 'physics' })).toEqual([code(6)]);
    expect(await codes({ q: 'বল', subject: 'physics' })).toContain(code(1));
    expect(await search({ q: 'বল' })).toEqual({ status: 400, code: 'NEEDS_SCOPE' });
  });

  it('digits/punctuation only, too short and filter-less empty queries get a code', async () => {
    expect(await search({ q: '২০২৪' })).toEqual({ status: 400, code: 'NO_LETTERS' });
    expect(await search({ q: '?!' })).toEqual({ status: 400, code: 'NO_LETTERS' });
    expect(await search({ q: 'ক' })).toEqual({ status: 400, code: 'TOO_SHORT' });
    expect(await search({ type: 'mcq' })).toEqual({ status: 400, code: 'NEEDS_QUERY' });
  });

  it('the threshold comes from AppSetting searchWordSimilarityThreshold', async () => {
    await prisma.appSetting.create({ data: { key: 'searchWordSimilarityThreshold', value: 0.95 } });
    expect(await codes({ q: 'দ্বিতীয় সূত্র বলের মান' })).not.toContain(code(1));
    await prisma.appSetting.deleteMany();
    expect(await codes({ q: 'দ্বিতীয় সূত্র বলের মান' })).toContain(code(1));
  });
});

describe('never public (N.7)', () => {
  it('examOnly, sample and drafts never appear; no answer-bearing field anywhere', async () => {
    for (const q of ['নিউটনের সূত্র', 'গোপন প্রশ্ন', 'নমুনা প্রশ্ন', 'খসড়া প্রশ্ন']) {
      const r = await search({ q }, student);
      if (r.status !== 200) throw new Error('unexpected');
      const got = r.body.items.map((i) => i.publicCode);
      for (const n of [7, 8, 9]) expect(got, q).not.toContain(code(n));
      expect(JSON.stringify(r.body)).not.toContain(MARK);
    }
  });

  it('a stale search row (isPublic forced true) still cannot surface an examOnly question', async () => {
    const id = (await prisma.question.findUniqueOrThrow({ where: { publicCode: code(7) } })).id;
    await prisma.questionSearch.update({ where: { questionId: id }, data: { isPublic: true } });
    expect(await codes({ q: 'গোপন প্রশ্ন' })).not.toContain(code(7));
    await prisma.questionSearch.update({ where: { questionId: id }, data: { isPublic: false } });
  });
});

describe('filters', () => {
  it('chapter, paper, topic (টাইপ), type, board, years, has appearance', async () => {
    const base = { subject: 'physics', paper: 'p1' };
    expect(await codes({ q: 'বল', ...base, chapter: 'c2' })).toEqual([code(10)]);
    expect(await codes({ q: 'বল', ...base, chapter: 'c1' })).not.toContain(code(10));
    expect(
      await codes({ q: 'নিউটনের সূত্র', ...base, chapter: 'c1', topic: 'kinetic-energy' }),
    ).toContain(code(1));
    expect(await codes({ q: 'নিউটনের সূত্র', type: 'cq' })).toEqual([cqCode]);
    expect(await codes({ q: 'নিউটনের সূত্র', type: 'mcq' })).not.toContain(cqCode);
    expect(
      await codes({ q: 'নিউটনের সূত্র', board: 'dhaka', yearFrom: '2024', yearTo: '2024' }),
    ).toEqual([code(1)]);
    expect(await codes({ q: '১ম সূত্র', has: '1' })).not.toContain(code(4));
    expect(await codes({ q: '১ম সূত্র' })).toContain(code(4));
    expect(await codes({ q: 'বল', subject: 'nope' })).toEqual([]);
  });

  it('filter-only search inside a chapter is allowed and ordered by latest year', async () => {
    const got = await codes({ subject: 'physics', paper: 'p1', chapter: 'c2' });
    expect(got).toEqual([code(10)]);
  });

  it('my status (signed in only): unseen and wrong; ignored for guests', async () => {
    await checkPracticeAnswer(
      prisma,
      { publicCode: code(1), versionNo: 1, selectedPosition: 1 },
      {
        user: student,
        guest: null,
        ipScopeKey: 'ip',
      },
    );
    expect(await codes({ q: 'নিউটনের সূত্র', my: 'wrong' }, student)).toEqual([code(1)]);
    expect(await codes({ q: 'নিউটনের সূত্র', my: 'unseen' }, student)).not.toContain(code(1));
    expect(await codes({ q: 'নিউটনের সূত্র', my: 'wrong' })).toContain(code(3)); // guest: filter ignored
  });
});

describe('pagination and totals (L.3)', () => {
  const all = async (raw: Record<string, string>, user: AuthUser | null) => {
    const out: string[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 5; i++) {
      const r = await search({ ...raw, ...(cursor ? { cursor } : {}) }, user);
      if (r.status !== 200) throw new Error('unexpected');
      out.push(...r.body.items.map((x) => x.publicCode));
      if (!r.body.nextCursor) break;
      cursor = r.body.nextCursor;
    }
    return out;
  };

  it('pages of 20 with a stable cursor: no duplicates, no gaps', async () => {
    const q = { q: 'বলবিদ্যার অনুশীলনী', subject: 'physics' };
    const first = await search(q, null);
    if (first.status !== 200) throw new Error('unexpected');
    expect(first.body.items).toHaveLength(20);
    expect(first.body.nextCursor).not.toBeNull();
    const got = await all(q, null);
    expect(new Set(got).size).toBe(got.length);
    expect(got.length).toBeGreaterThanOrEqual(25);
    for (const n of FILLERS) expect(got).toContain(code(n));
    expect(await all(q, null)).toEqual(got); // same order every time
  });

  it('guests get no total ("২০+" in the UI); signed-in users get a capped count on page 1', async () => {
    const q = { q: 'বলবিদ্যার অনুশীলনী', subject: 'physics' };
    const g = await search(q, null);
    const u = await search(q, student);
    if (g.status !== 200 || u.status !== 200) throw new Error('unexpected');
    expect(g.body.total).toBeNull();
    expect(u.body.total?.n).toBeGreaterThanOrEqual(25);
    expect(u.body.total?.capped).toBe(false);
    const next = await search({ ...q, cursor: u.body.nextCursor! }, student);
    if (next.status !== 200) throw new Error('unexpected');
    expect(next.body.total).toBeNull();
  });

  it('a cursor from another search or a forged one is BAD_CURSOR', async () => {
    const a = await search({ q: 'বলবিদ্যার অনুশীলনী', subject: 'physics' });
    if (a.status !== 200) throw new Error('unexpected');
    expect(
      await search({ q: 'বলবিদ্যার প্রশ্ন', subject: 'physics', cursor: a.body.nextCursor! }),
    ).toEqual({
      status: 400,
      code: 'BAD_CURSOR',
    });
    expect(await search({ q: 'নিউটন', cursor: 'bm90LWpzb24' })).toEqual({
      status: 400,
      code: 'BAD_CURSOR',
    });
  });
});

describe('result items', () => {
  it('snippet highlights the match; badges carry names and board/year, never a raw title code', async () => {
    const r = await search({ q: 'দ্বিতীয় সূত্র' });
    if (r.status !== 200) throw new Error('unexpected');
    const it1 = r.body.items.find((i) => i.publicCode === code(1));
    expect(it1?.snippet.filter((p) => p.hit).map((p) => p.text)).toEqual(['দ্বিতীয়', 'সূত্র']);
    expect(it1?.subject?.slug).toBe('physics');
    expect(it1?.chapter?.slug).toBe('c1');
    expect(it1?.topic?.slug).toBe('kinetic-energy');
    expect(it1?.appearances[0]).toMatchObject({ bodySlug: 'dhaka', year: 2024 });
  });
});

describe('filter choices (OV-08)', () => {
  it("active tree, the chosen chapter's টাইপ list, boards with papers and the year span; names only", async () => {
    const f = await loadSearchFacets(prisma, { subject: 'physics', paper: 'p1', chapter: 'c1' });
    const phy = f.subjects.find((x) => x.slug === 'physics');
    expect(phy?.papers.find((p) => p.slug === 'p1')?.chapters.map((c) => c.slug)).toEqual(
      expect.arrayContaining(['c1', 'c2']),
    );
    expect(f.topics.map((t) => t.slug)).toContain('kinetic-energy');
    expect(f.boards.map((b) => b.slug)).toContain('dhaka');
    expect(f.years?.max).toBeGreaterThanOrEqual(2024);
    expect(JSON.stringify(f)).not.toContain(MARK); // no stem, option or explanation text
    expect((await loadSearchFacets(prisma, {})).topics).toEqual([]);
  });
});

describe('EXPLAIN (L.8): the trigram index serves both paths', () => {
  // On a few dozen rows the planner prefers the boolean isPublic btree (cheaper on a tiny table, useless on a real
  // one). Hiding it inside a rolled-back transaction shows the partial trigram index can serve both queries. The
  // realistic EXPLAIN ANALYZE (30,000+ questions, p95 <= 300 ms) is a manual record, PRD L.8.
  const ROLLBACK = new Error('rollback');
  async function plan(): Promise<{ trgm: string; like: string }> {
    let out = { trgm: '', like: '' };
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRaw`DROP INDEX "QuestionSearch_isPublic_idx"`;
        await tx.$executeRaw`SET LOCAL enable_seqscan = off`;
        const text = (rows: { 'QUERY PLAN': string }[]) =>
          rows.map((r) => r['QUERY PLAN']).join('\n');
        out = {
          trgm: text(
            await tx.$queryRaw`EXPLAIN SELECT s."questionId" FROM "QuestionSearch" s
              WHERE s."isPublic" AND 'নিউটনের সূত্র'::text <% s."searchText"`,
          ),
          like: text(
            await tx.$queryRaw`EXPLAIN SELECT s."questionId" FROM "QuestionSearch" s
              WHERE s."isPublic" AND s."searchText" ILIKE '%তাপ%'`,
          ),
        };
        throw ROLLBACK;
      })
      .catch((e: unknown) => {
        if (e !== ROLLBACK) throw e;
      });
    return out;
  }

  it('uses qsearch_trgm for <% and for a 3-character ILIKE', async () => {
    const p = await plan();
    expect(p.trgm).toContain('qsearch_trgm');
    expect(p.like).toContain('qsearch_trgm');
    // the rollback restored the index
    const idx = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_indexes WHERE indexname = 'QuestionSearch_isPublic_idx'`;
    expect(idx[0]?.n).toBe(1);
  });
});
