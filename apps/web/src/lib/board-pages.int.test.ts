import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it } from 'vitest';
import { uuidv7 } from '@hsc/db';
import {
  BoardChooserPageView,
  BoardPaperPageView,
  BoardPapersPageView,
  BoardSubjectsPageView,
  BoardYearsPageView,
} from '@/components/student/board-page-views';
import {
  PUBLIC_QUESTION_WHERE,
  boardPaperMoreSchema,
  toBoardPaperIslandProps,
  type BoardPaperPageDTO,
} from '@/dto/public/questions';
import { getDict } from '@/i18n';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { loadGolden, type GoldenDoc } from '@/lib/golden/load';
import { goldenAcademicWorld, uploadGolden } from '@/lib/golden/test-world';
import {
  appearance,
  commit,
  file,
  importFile,
  mapping,
  mcq,
  prisma,
  resetWorld,
  wipe,
} from '@/lib/imports/test-support';
import {
  BLOCK,
  DRAFT,
  EXAM_ONLY,
  LAST,
  MARK,
  PLAIN,
  PUBLIC_MCQ,
  SAMPLE,
  buildPublicWorld,
} from '@/lib/public-test-world';
import { sectionSlug } from './board-nav';
import {
  boardJsonLd,
  boardMetadata,
  boardPaperJsonLd,
  chooserHead,
  loadBoardChooserPage,
  loadBoardPaperSection,
  loadBoardPapersPage,
  loadBoardSubjectsPage,
  loadBoardYearsPage,
  loadPaperStems,
  paperHead,
  papersHead,
  subjectsHead,
  yearsHead,
  type BoardPaperParams,
} from './board-pages';
import { revealQuestion, type RevealCaller } from './reveal/reveal';

// PRD N.7 public-page leak test for PUB-06 `/board/[body]/[year]/[subject]/[paper]/[section]` (K.7, L.2, L.3), plus
// the board-flow rules of P2-S1c: printed (sortKey) order, whole passage blocks, honest partial counts, the `single`
// paper slug and empty states. For each page: the SSR HTML of the page's own element tree (BoardPaperPageView: JSON-LD
// script, shell, jump list, client list), the island props that cross into client components (the RSC payload), the
// OpenGraph/Twitter metadata and the JSON-LD, all built from the real database by the page's own functions; and every
// "আরও দেখাও" page body the API returns (`loadBoardPaperSection` + the route's strict schema). Two worlds: the marker
// world (every answer string carries "GOLD-") and the Golden Dataset, searched for the exact answer HTML the reveal
// API returns for the same questions. Rendered component output, not HTTP; the CI gallery covers the served pages.
const ORIGIN = 'https://example.test';
const t = getDict('bn');
const B = t.student.board;

/** Data field names that only answer-bearing DTOs use. */
const ANSWER_FIELDS =
  /"(correctPosition|isCorrect|answerHtml|answers|noteHtml|optionNotes|conceptHtml|reasoningHtml|misconceptionHtml|explanation|correctOption|answerKey|aiAssisted)"/;
const ANSWER_ATTRS =
  /correctPosition|isCorrect|answerHtml|noteHtml|conceptHtml|reasoningHtml|misconceptionHtml|optionNotes|correctOption|answerKey/;

afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

type Parts = Record<'html' | 'props' | 'metadata' | 'jsonLd', string>;

/** Everything PUB-06 puts on the wire for page 1, rendered exactly as the route renders it. */
async function paperWire(p: BoardPaperParams) {
  const page = await loadBoardPaperSection(prisma, p);
  if (!page) throw new Error(`not a board paper: ${JSON.stringify(p)}`);
  const head = paperHead(page, t);
  const stems = await loadPaperStems(
    prisma,
    page.items.map((i) => i.question.publicCode),
  );
  const jsonLd = boardPaperJsonLd(page, head, stems, ORIGIN, t) ?? '';
  const html = renderToStaticMarkup(
    createElement(BoardPaperPageView, { page, jsonLd, fixture: { pathname: head.path } }),
  );
  const parts: Parts = {
    html,
    props: JSON.stringify(toBoardPaperIslandProps(page)),
    metadata: JSON.stringify(boardMetadata(head, ORIGIN, t)),
    jsonLd,
  };
  return { page, head, parts };
}

/** Every further page the "আরও দেখাও" API serves after page 1, as the response body it would send. */
async function walkMore(p: BoardPaperParams, first: BoardPaperPageDTO) {
  const bodies: string[] = [];
  const items = [...first.items];
  let cursor = first.nextCursor;
  for (let guard = 0; cursor && guard < 100; guard++) {
    const more = await loadBoardPaperSection(prisma, p, cursor);
    if (!more) throw new Error(`cursor rejected: ${cursor}`);
    const body = boardPaperMoreSchema.parse({ items: more.items, nextCursor: more.nextCursor });
    bodies.push(JSON.stringify(body));
    items.push(...body.items);
    cursor = body.nextCursor;
  }
  expect(cursor, 'cursor walk ends').toBeNull();
  return { bodies, items };
}

function expectNoAnswerShape(label: string, parts: Parts, more: string[] = []) {
  for (const [part, text] of Object.entries(parts))
    expect(text, `${label} ${part}`).not.toMatch(ANSWER_FIELDS);
  more.forEach((b, i) => expect(b, `${label} more#${i}`).not.toMatch(ANSWER_FIELDS));
  expect(parts.html, `${label} html`).not.toMatch(ANSWER_ATTRS);
  expect(parts.jsonLd, `${label} jsonLd`).not.toMatch(/acceptedAnswer|suggestedAnswer/);
}

/** The printed-order and whole-block invariants of a fully walked section. */
function expectPrintedOrder(label: string, items: BoardPaperPageDTO['items']) {
  const keys = items.map((i) => i.sortKey);
  expect(keys, `${label} sortKey order`).toEqual([...keys].sort((a, b) => a - b));
  expect(new Set(items.map((i) => i.question.publicCode)).size, `${label} no repeats`).toBe(
    items.length,
  );
  // A passage's members form one consecutive run: never split, never interleaved.
  const seen = new Set<string>();
  let prev: string | null = null;
  for (const i of items) {
    const id = i.question.stimulus?.id ?? null;
    if (id && id !== prev) {
      expect(seen.has(id), `${label} passage ${id} split`).toBe(false);
      seen.add(id);
    }
    prev = id;
  }
}

const asUser = (user: AuthUser): RevealCaller => ({ user, guest: null, ipScopeKey: 'ip-a' });
const hrefOrder = (html: string, codes: string[]) =>
  codes.map((c) => html.indexOf(`href="/q/${c}"`));
const DHAKA_P1 = { body: 'dhaka', year: '2025', subject: 'physics', paper: 'p1' };
const MCQ_PAGE: BoardPaperParams = { ...DHAKA_P1, section: 'mcq' };
const CQ_PAGE: BoardPaperParams = { ...DHAKA_P1, section: 'cq' };
const ICT_PAGE: BoardPaperParams = {
  body: 'all-boards',
  year: '2024',
  subject: 'ict',
  paper: 'single',
  section: 'combined',
};
const PERMUTED = (n: number) => (n === 1 ? '99(ক)' : String(100 - n));

describe('N.7 board paper page: marker world', () => {
  let mcqCode: (n: number) => string;
  let cqCode: string;
  let ictCode: string;
  let student: AuthUser;

  it('builds the world', async () => {
    ({ mcqCode, cqCode } = await buildPublicWorld());
    student = await makeUser(prisma, { roles: ['STUDENT'] });
    const names = (bn: string, en: string) => ({ nameBn: bn, nameEn: en });
    const cv = await prisma.curriculumVersion.findFirstOrThrow({ select: { id: true } });
    const physics = await prisma.subject.findFirstOrThrow({ where: { code: 'PHY' } });
    // Physics 2nd paper exists but has no published question; Sylhet board has none at all; ALL_BOARDS carries the
    // combined ICT paper; a university body is not a board and never appears in the board flow.
    await prisma.paper.create({
      data: {
        id: uuidv7(),
        subjectId: physics.id,
        paperNo: 2,
        slug: 'p2',
        ...names('২য় পত্র', 'P2'),
      },
    });
    await prisma.examBody.createMany({
      data: [
        {
          id: uuidv7(),
          type: 'EDUCATION_BOARD',
          code: 'SYL',
          slug: 'sylhet',
          sortOrder: 7,
          ...names('সিলেট', 'Sylhet'),
        },
        {
          id: uuidv7(),
          type: 'EDUCATION_BOARD',
          code: 'ALL_BOARDS',
          slug: 'all-boards',
          sortOrder: 99,
          ...names('সকল বোর্ড', 'All boards'),
        },
        {
          id: uuidv7(),
          type: 'UNIVERSITY',
          code: 'DU',
          slug: 'du',
          ...names('ঢাকা বিশ্ববিদ্যালয়', 'DU'),
        },
      ],
    });
    const ict = await prisma.subject.create({
      data: {
        id: uuidv7(),
        curriculumVersionId: cv.id,
        code: 'ICT',
        slug: 'ict',
        ...names('তথ্য ও যোগাযোগ প্রযুক্তি', 'ICT'),
      },
    });
    // The one paper's own slug and name are not what the URL and headings use.
    await prisma.paper.create({
      data: {
        id: uuidv7(),
        subjectId: ict.id,
        paperNo: 0,
        slug: 'ict-only',
        ...names('একক পত্র', 'Single'),
      },
    });
    const ictDoc = file([
      mcq(1, {
        importKey: 'hsc-ict-all2024-mcq-01',
        stem: 'কোনটি একটি ইনপুট যন্ত্র?',
        options: [{ text: 'কী-বোর্ড' }, { text: 'মনিটর' }, { text: 'প্রিন্টার' }, { text: 'স্পিকার' }],
        publish: true,
        mappings: [mapping],
        appearances: [
          appearance(7, {
            body: 'ALL_BOARDS',
            year: 2024,
            subject: 'ICT',
            paper: 0,
            section: 'COMBINED',
            citation: 'HSC 2024 All boards ICT, Q7',
          }),
        ],
        explanation: { tier: 1, concept: `${MARK}ICT-CONCEPT`, origin: 'HUMAN' },
      }),
    ]);
    const r = await importFile(ictDoc);
    expect(r.batch.status).toBe('COMMITTED');
    ictCode = (
      await prisma.question.findFirstOrThrow({
        where: { importKey: 'hsc-ict-all2024-mcq-01' },
        select: { publicCode: true },
      })
    ).publicCode;

    // Printed order is not import order: the plain questions 1…18 are renumbered in reverse as 99…82 (free keys; one
    // label is not a plain number), the passage keeps 19–21 and the last question 25.
    const plain = await prisma.question.findMany({
      where: { publicCode: { in: PLAIN.map((n) => mcqCode(n)) } },
      select: { id: true, publicCode: true },
    });
    const source = await prisma.examSource.findFirstOrThrow({
      where: { examBody: { code: 'DHA' }, section: 'MCQ' },
      select: { id: true },
    });
    for (const q of plain) {
      const n = PLAIN.find((x) => mcqCode(x) === q.publicCode) as number;
      await prisma.questionAppearance.updateMany({
        where: { examSourceId: source.id, questionId: q.id },
        data: { sortKey: 100 - n, questionNumberLabel: PERMUTED(n) },
      });
    }
    // The board printed 25 MCQs; 22 are public (draft, sample and examOnly are not).
    await prisma.examSource.update({
      where: { id: source.id },
      data: { expectedQuestionCount: 25 },
    });
  }, 120_000);

  /** Printed order: the passage (19–21), then 25, then the renumbered plain questions 82…99. */
  const printed = () => [
    ...BLOCK.map((n) => mcqCode(n)),
    mcqCode(LAST),
    ...[...PLAIN].reverse().map((n) => mcqCode(n)),
  ];

  it('MCQ page: printed order, honest partial count, no answer in HTML, props, metadata, JSON-LD or API pages', async () => {
    const w = await paperWire(MCQ_PAGE);
    const { bodies, items } = await walkMore(MCQ_PAGE, w.page);
    for (const [part, text] of Object.entries(w.parts)) expect(text, part).not.toContain(MARK);
    bodies.forEach((b) => expect(b).not.toContain(MARK));
    expectNoAnswerShape('mcq', w.parts, bodies);

    expect(w.page.availableCount).toBe(PUBLIC_MCQ.length);
    expect(w.page.expectedCount).toBe(25);
    expect(w.parts.html).toContain('২৫টির মধ্যে ২২টি প্রশ্ন আছে');
    expect(items.map((i) => i.question.publicCode)).toEqual(printed());
    expectPrintedOrder('mcq', items);
    // page 1 in the HTML, in printed order; the rest comes from the API
    const first = w.page.items.map((i) => i.question.publicCode);
    expect(first).toEqual(printed().slice(0, w.page.items.length));
    const at = hrefOrder(w.parts.html, first);
    expect(at.every((x) => x >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(bodies.length).toBeGreaterThan(0);
    expect(w.parts.html).toContain(`>${B.loadMore}<`);
    expect(w.parts.html).toContain('>প্রশ্ন ৮২<');
    const last = await loadBoardPaperSection(prisma, MCQ_PAGE, w.page.nextCursor ?? '');
    expect(last?.items.map((i) => i.questionNumberLabel)).toEqual(['98', '99(ক)']);

    // K.7 head: canonical clean path, Bengali OG, Quiz/Question JSON-LD by printed number, no public code in names
    const meta = JSON.parse(w.parts.metadata) as {
      title: string;
      alternates: { canonical: string };
      openGraph: { title: string; locale: string };
      robots?: unknown;
    };
    expect(meta.alternates.canonical).toBe('/board/dhaka/2025/physics/p1/mcq');
    expect(meta.openGraph.locale).toBe('bn_BD');
    expect(meta.robots).toBeUndefined();
    expect(w.parts.jsonLd).toContain('"BreadcrumbList"');
    expect(w.parts.jsonLd).toContain('"Quiz"');
    expect(w.parts.jsonLd).toContain('"name":"প্রশ্ন ১৯"');
    const h1 = w.parts.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '';
    const topBar = w.parts.html.match(/<header[\s\S]*?<\/header>/)?.[0] ?? '';
    expect(h1.length).toBeGreaterThan(0);
    for (const code of first) {
      expect(h1).not.toContain(code);
      expect(topBar).not.toContain(code);
      expect(meta.title).not.toContain(code);
      expect(meta.openGraph.title).not.toContain(code);
      expect(w.parts.jsonLd).not.toMatch(new RegExp(`"name":"[^"]*${code}`));
      expect(w.parts.html).toContain(`href="/q/${code}"`);
    }
  });

  it('a passage block is whole: the passage once, its printed range, members in order under it', async () => {
    const w = await paperWire(MCQ_PAGE);
    const html = w.parts.html;
    expect(html.split('data-testid="paper-passage"').length - 1).toBe(1);
    expect(html.split('নিচের উদ্দীপকটি পড়ো').length - 1).toBe(1);
    expect(html).toContain('(প্রশ্ন ১৯–২১)');
    const block = html.slice(html.indexOf('data-testid="paper-passage"'));
    const at = hrefOrder(
      block,
      BLOCK.map((n) => mcqCode(n)),
    );
    expect(at.every((x) => x > block.indexOf('নিচের উদ্দীপকটি পড়ো'))).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('draft, sample and examOnly are neither shown nor counted', async () => {
    const { items } = await walkMore(MCQ_PAGE, (await paperWire(MCQ_PAGE)).page);
    const shown = new Set(items.map((i) => i.question.publicCode));
    for (const n of [DRAFT, SAMPLE, EXAM_ONLY])
      expect(shown.has(mcqCode(n)), String(n)).toBe(false);
    expect(items).toHaveLength(PUBLIC_MCQ.length);
  });

  it('positive control: the shown questions reveal GOLD- answers through the API path', async () => {
    for (const code of [
      mcqCode(PLAIN[0] as number),
      mcqCode(BLOCK[1] as number),
      cqCode,
      ictCode,
    ]) {
      const r = await revealQuestion(prisma, code, asUser(student));
      expect(r.status, code).toBe(200);
      expect(JSON.stringify(r), code).toContain(MARK);
    }
  });

  it('CQ page: prompts and marks only, no partial line without an expected count', async () => {
    const w = await paperWire(CQ_PAGE);
    for (const [part, text] of Object.entries(w.parts)) expect(text, part).not.toContain(MARK);
    expectNoAnswerShape('cq', w.parts);
    expect(w.page.items.map((i) => i.question.publicCode)).toEqual([cqCode]);
    expect(w.parts.html).toContain('১টি প্রশ্ন');
    expect(w.parts.html).not.toContain('টির মধ্যে');
    expect(w.page.sections.map((s) => [s.section, s.count])).toEqual([
      ['MCQ', PUBLIC_MCQ.length],
      ['CQ', 1],
    ]);
  });

  it('one-paper subject: `single` in the URL, the subject name as the paper, never "একক পত্র"', async () => {
    const w = await paperWire(ICT_PAGE);
    for (const [part, text] of Object.entries(w.parts)) expect(text, part).not.toContain(MARK);
    expectNoAnswerShape('ict', w.parts);
    expect(w.page.items.map((i) => i.question.publicCode)).toEqual([ictCode]);
    expect(w.page.body.isAllBoards).toBe(true);
    expect(w.page.paper).toEqual({ slug: 'single', nameBn: 'একক পত্র', isSingle: true });
    // What a reader or a search engine sees (the props carry the stored name as data, like /q's appearances).
    for (const part of ['html', 'metadata', 'jsonLd'] as const) {
      expect(w.parts[part], part).not.toContain('একক পত্র');
      expect(w.parts[part], part).not.toContain('ict-only');
    }
    expect(w.parts.metadata).toContain('/board/all-boards/2024/ict/single/combined');
    expect(w.parts.html).toContain('তথ্য ও যোগাযোগ প্রযুক্তি');
    // the paper's own slug is not a second URL for the same paper
    expect(await loadBoardPaperSection(prisma, { ...ICT_PAGE, paper: 'ict-only' })).toBeNull();
    const papers = await loadBoardPapersPage(prisma, {
      body: 'all-boards',
      year: '2024',
      subject: 'ict',
    });
    expect(papers?.items.map((p) => [p.slug, p.isSingle])).toEqual([['single', true]]);
    const html = renderToStaticMarkup(
      createElement(BoardPapersPageView, { data: papers!, jsonLd: null }),
    );
    expect(html).toContain('href="/board/all-boards/2024/ict/single/combined"');
    expect(html).not.toContain('একক পত্র');
  });

  it('empty section of a published paper: honest empty page, not indexed; unknown pages are 404', async () => {
    const page = await loadBoardPaperSection(prisma, { ...ICT_PAGE, section: 'mcq' });
    expect(page?.items).toEqual([]);
    expect(page?.availableCount).toBe(0);
    const head = paperHead(page!, t);
    expect(head.index).toBe(false);
    expect(JSON.stringify(boardMetadata(head, ORIGIN, t))).toContain('"index":false');
    const html = renderToStaticMarkup(
      createElement(BoardPaperPageView, {
        page: page!,
        jsonLd: null,
        fixture: { pathname: head.path },
      }),
    );
    expect(html).toContain(B.emptySection);
    expect(boardPaperJsonLd(page!, head, new Map(), ORIGIN, t)).not.toContain('"Quiz"');

    const nulls: BoardPaperParams[] = [
      { ...DHAKA_P1, paper: 'p2', section: 'mcq' }, // a paper with nothing published
      { ...MCQ_PAGE, body: 'sylhet' },
      { ...MCQ_PAGE, body: 'du' }, // not a board
      { ...MCQ_PAGE, body: 'Dhaka' },
      { ...MCQ_PAGE, year: '2024' },
      { ...MCQ_PAGE, year: '1800' },
      { ...MCQ_PAGE, section: 'MCQ' },
      { ...MCQ_PAGE, section: 'essay' },
      { ...MCQ_PAGE, paper: 'single' }, // physics has numbered papers
    ];
    for (const p of nulls)
      expect(await loadBoardPaperSection(prisma, p), JSON.stringify(p)).toBeNull();
    for (const bad of ['x', 'eyJzIjoxfQ', '!!!'])
      expect(await loadBoardPaperSection(prisma, MCQ_PAGE, bad), bad).toBeNull();
  });

  it('PUB-02…PUB-05 lists: every board, honest counts and empty states, no answers', async () => {
    const chooser = await loadBoardChooserPage(prisma);
    expect(chooser?.items.map((b) => b.slug)).toEqual(['dhaka', 'sylhet', 'all-boards']);
    const years = await loadBoardYearsPage(prisma, { body: 'dhaka' });
    expect(years?.items).toEqual([{ year: 2025, paperCount: 1 }]);
    expect((await loadBoardYearsPage(prisma, { body: 'sylhet' }))?.items).toEqual([]);
    expect(await loadBoardYearsPage(prisma, { body: 'du' })).toBeNull();
    const subjects = await loadBoardSubjectsPage(prisma, { body: 'dhaka', year: '2025' });
    expect(subjects?.items.map((s) => [s.slug, s.paperCount])).toEqual([['physics', 1]]);
    expect((await loadBoardSubjectsPage(prisma, { body: 'dhaka', year: '2019' }))?.items).toEqual(
      [],
    );
    const papers = await loadBoardPapersPage(prisma, { ...DHAKA_P1 });
    expect(papers?.items.map((p) => [p.slug, p.sections.map((s) => [s.section, s.count])])).toEqual(
      [
        [
          'p1',
          [
            ['MCQ', PUBLIC_MCQ.length],
            ['CQ', 1],
          ],
        ],
        ['p2', []],
      ],
    );
    expect(await loadBoardPapersPage(prisma, { ...DHAKA_P1, year: '2019' })).toBeNull();

    const renders = [
      [chooserHead(t), createElement(BoardChooserPageView, { data: chooser!, jsonLd: null })],
      [yearsHead(years!, t), createElement(BoardYearsPageView, { data: years!, jsonLd: null })],
      [
        subjectsHead(subjects!, t),
        createElement(BoardSubjectsPageView, { data: subjects!, jsonLd: null }),
      ],
      [papersHead(papers!, t), createElement(BoardPapersPageView, { data: papers!, jsonLd: null })],
    ] as const;
    for (const [head, el] of renders) {
      const out = [
        renderToStaticMarkup(el),
        JSON.stringify(boardMetadata(head, ORIGIN, t)),
        boardJsonLd(head, ORIGIN) ?? '',
      ];
      for (const text of out) {
        expect(text, head.path).not.toContain(MARK);
        expect(text, head.path).not.toMatch(ANSWER_FIELDS);
      }
    }
    expect(renderToStaticMarkup(renders[3][1])).toContain(B.notAdded);
    const sylhet = renderToStaticMarkup(
      createElement(BoardYearsPageView, {
        data: (await loadBoardYearsPage(prisma, { body: 'sylhet' }))!,
        jsonLd: null,
      }),
    );
    expect(sylhet).toContain(B.noYears);
  });
});

/** Every HTML string of a reveal body: the exact answer content a leak would carry. */
function answerStrings(body: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown, key = '') => {
    if (typeof v === 'string') {
      if (/Html$/.test(key)) out.push(v);
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, k);
  };
  walk(body);
  return out;
}

describe('N.7 board paper page: Golden Dataset', () => {
  const set = loadGolden();

  it('every board paper section, every page, omits the answer HTML its questions reveal', async () => {
    await resetWorld();
    await goldenAcademicWorld(set);
    // Published, non-sample copies (test database only), so every board appearance is on a public page.
    const doc: GoldenDoc = structuredClone(set.doc);
    for (const r of doc.records) Object.assign(r, { isSample: false, publish: true });
    const dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-n7-board-'));
    try {
      const batch = await commit(await uploadGolden(set, dir, doc, 'golden-n7-board.zip'));
      expect(batch.status).toBe('COMMITTED');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    const examOnly = new Set(doc.records.filter((r) => r.examOnly).map((r) => r.importKey));

    const sources = await prisma.examSource.findMany({
      where: {
        status: 'ACTIVE',
        examKind: { in: ['HSC_BOARD', 'SSC_BOARD'] },
        setCode: null,
        examBody: { type: 'EDUCATION_BOARD' },
        appearances: { some: { question: PUBLIC_QUESTION_WHERE } },
      },
      select: {
        examYear: true,
        section: true,
        examBody: { select: { slug: true } },
        subject: { select: { slug: true } },
        paper: { select: { slug: true, paperNo: true } },
        _count: { select: { appearances: { where: { question: PUBLIC_QUESTION_WHERE } } } },
      },
    });
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.some((s) => s.examBody.slug === 'all-boards')).toBe(true);

    let searched = 0;
    for (const s of sources) {
      const p: BoardPaperParams = {
        body: s.examBody.slug,
        year: String(s.examYear),
        subject: s.subject.slug,
        paper: !s.paper || s.paper.paperNo === 0 ? 'single' : s.paper.slug,
        section: sectionSlug(s.section),
      };
      const label = Object.values(p).join('/');
      const w = await paperWire(p);
      const { bodies, items } = await walkMore(p, w.page);
      expectNoAnswerShape(label, w.parts, bodies);
      expectPrintedOrder(label, items);
      expect(items, label).toHaveLength(s._count.appearances);
      expect(w.page.availableCount, label).toBe(s._count.appearances);
      const keys = await prisma.question.findMany({
        where: { publicCode: { in: items.map((i) => i.question.publicCode) } },
        select: { importKey: true },
      });
      expect(
        keys.some((k) => examOnly.has(k.importKey ?? '')),
        label,
      ).toBe(false);

      const wire = [...Object.entries(w.parts), ...bodies.map((b, i) => [`more#${i}`, b] as const)];
      const publicText = JSON.stringify(items);
      for (const item of items) {
        const r = await revealQuestion(prisma, item.question.publicCode, asUser(student));
        expect(r.status, item.question.publicCode).toBe(200);
        // An answer string that is also legitimately public (e.g. a note equal to an option) is not a leak.
        const needles = answerStrings(r).filter((x) => x.length >= 12 && !publicText.includes(x));
        for (const needle of needles) {
          searched++;
          for (const [part, text] of wire)
            expect(text.includes(needle), `${label} ${part}: ${needle.slice(0, 60)}`).toBe(false);
        }
      }
    }
    expect(searched).toBeGreaterThan(sources.length); // the control: real answer content was searched for
  }, 300_000);
});
