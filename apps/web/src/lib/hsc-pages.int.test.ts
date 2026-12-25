import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it } from 'vitest';
import { uuidv7 } from '@hsc/db';
import {
  HscChapterPageView,
  HscChaptersPageView,
  HscPapersPageView,
  HscSubjectsPageView,
} from '@/components/student/hsc-page-views';
import {
  chapterQuestionPageSchema,
  toHscChapterIslandProps,
  type HscChapterPageDTO,
} from '@/dto/public/questions';
import { getDict } from '@/i18n';
import { file, importFile, mcq, prisma, wipe } from '@/lib/imports/test-support';
import {
  BLOCK,
  DRAFT,
  EXAM_ONLY,
  MARK,
  PUBLIC_MCQ,
  SAMPLE,
  buildPublicWorld,
} from '@/lib/public-test-world';
import { boardJsonLd, boardMetadata } from './board-pages';
import { HSC_FIRST_PAGE } from './hsc-nav';
import {
  hscChapterHead,
  hscChaptersHead,
  hscPapersHead,
  hscSubjectsHead,
  loadHscChapterMore,
  loadHscChapterPage,
  loadHscChaptersPage,
  loadHscPapersPage,
  loadHscSubjectsPage,
  type HscParams,
} from './hsc-pages';
import { sitemapFileUrls, sitemapFiles, urlsetXml } from './sitemap';

// P2-S1d: PRD N.7 public-page leak test for the HSC chapter flow PUB-08…PUB-12 and the sitemaps (K.7, L.2), plus
// the browse rules: first 10 stems in HTML, cursor "আরও দেখাও" (L.3), whole passage blocks, honest empty states,
// the `single` paper slug. Rendered with the pages' own element trees and heads against the real database; the
// marker world carries "GOLD-" in every answer string.
const ORIGIN = 'https://example.test';
const t = getDict('bn');
const H = t.student.hsc;

const ANSWER_FIELDS =
  /"(correctPosition|isCorrect|answerHtml|answers|noteHtml|optionNotes|conceptHtml|reasoningHtml|misconceptionHtml|explanation|correctOption|answerKey|aiAssisted)"/;
const ANSWER_ATTRS =
  /correctPosition|isCorrect|answerHtml|noteHtml|conceptHtml|reasoningHtml|misconceptionHtml|optionNotes|correctOption|answerKey/;

afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

const C1: HscParams = { subject: 'physics', paper: 'p1', chapter: 'c1' };
const C2: HscParams = { subject: 'physics', paper: 'p1', chapter: 'c2' };
const KE: HscParams = { ...C1, topic: 'kinetic-energy' };
const ICT: HscParams = { subject: 'ict', paper: 'single', chapter: 'ict-c1' };
/** World: every public MCQ plus the CQ is mapped to physics p1 chapter 1, topic kinetic-energy. */
const PUBLIC_IN_C1 = PUBLIC_MCQ.length + 1;

function chapterWire(page: HscChapterPageDTO) {
  const head = hscChapterHead(page, t);
  const jsonLd = boardJsonLd(head, ORIGIN) ?? '';
  const html = renderToStaticMarkup(
    createElement(HscChapterPageView, { page, jsonLd, fixture: { pathname: head.path } }),
  );
  return {
    head,
    parts: {
      html,
      props: JSON.stringify(toHscChapterIslandProps(page)),
      metadata: JSON.stringify(boardMetadata(head, ORIGIN, t)),
      jsonLd,
    },
  };
}

function expectClean(label: string, texts: Record<string, string>) {
  for (const [part, text] of Object.entries(texts)) {
    expect(text, `${label} ${part}`).not.toContain(MARK);
    expect(text, `${label} ${part}`).not.toMatch(ANSWER_FIELDS);
  }
  if (texts.html) expect(texts.html, `${label} html`).not.toMatch(ANSWER_ATTRS);
  if (texts.jsonLd)
    expect(texts.jsonLd, `${label} jsonLd`).not.toMatch(/acceptedAnswer|suggestedAnswer/);
}

/** The API's "আরও দেখাও" bodies after page 1, exactly as the route serializes them. */
async function walkMore(p: HscParams, first: HscChapterPageDTO) {
  const bodies: string[] = [];
  const codes = first.items.map((i) => i.publicCode);
  let cursor = first.nextCursor;
  for (let guard = 0; cursor && guard < 50; guard++) {
    const more = await loadHscChapterMore(prisma, p, cursor);
    if (!more) throw new Error(`cursor rejected: ${cursor}`);
    const body = chapterQuestionPageSchema.parse(more);
    bodies.push(JSON.stringify(body));
    codes.push(...body.items.map((i) => i.publicCode));
    cursor = body.nextCursor;
  }
  expect(cursor, 'cursor walk ends').toBeNull();
  return { bodies, codes };
}

describe('N.7 HSC chapter flow and sitemaps: marker world', () => {
  let mcqCode: (n: number) => string;
  let cqCode: string;
  let ictCode: string;

  it('builds the world', async () => {
    ({ mcqCode, cqCode } = await buildPublicWorld());
    const cv = await prisma.curriculumVersion.findFirstOrThrow({ select: { id: true } });
    // ICT: one paper (paperNo 0) whose own slug and name never reach the URL or headings.
    const ict = await prisma.subject.create({
      data: {
        id: uuidv7(),
        curriculumVersionId: cv.id,
        code: 'ICT',
        slug: 'ict',
        nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি',
        nameEn: 'ICT',
      },
    });
    const paper = await prisma.paper.create({
      data: {
        id: uuidv7(),
        subjectId: ict.id,
        paperNo: 0,
        slug: 'ict-only',
        nameBn: 'একক পত্র',
        nameEn: 'Single',
      },
    });
    await prisma.chapter.create({
      data: {
        id: uuidv7(),
        paperId: paper.id,
        chapterNo: 1,
        slug: 'ict-c1',
        nameBn: 'বিশ্ব ও বাংলাদেশ প্রেক্ষিত',
        nameEn: 'ICT C1',
      },
    });
    const r = await importFile(
      file([
        mcq(1, {
          importKey: 'hsc-ict-ch1-mcq-01',
          stem: 'কোনটি একটি ইনপুট যন্ত্র?',
          options: [
            { text: 'কী-বোর্ড' },
            { text: 'মনিটর' },
            { text: 'প্রিন্টার' },
            { text: 'স্পিকার' },
          ],
          publish: true,
          mappings: [{ subject: 'ICT', paper: 0, chapter: 1, primary: true }],
          explanation: { tier: 1, concept: `${MARK}ICT-CONCEPT`, origin: 'HUMAN' },
        }),
      ]),
    );
    expect(r.batch.status).toBe('COMMITTED');
    ictCode = (
      await prisma.question.findFirstOrThrow({
        where: { importKey: 'hsc-ict-ch1-mcq-01' },
        select: { publicCode: true },
      })
    ).publicCode;
  }, 120_000);

  it('PUB-11: first 10 stems in HTML, cursor walk to every public question, no answer anywhere', async () => {
    const page = await loadHscChapterPage(prisma, C1);
    if (!page) throw new Error('no chapter page');
    const w = chapterWire(page);
    const { bodies, codes } = await walkMore(C1, page);
    expectClean('c1', w.parts);
    bodies.forEach((b, i) => expectClean(`c1 more#${i}`, { body: b }));

    expect(page.items.length).toBeLessThanOrEqual(HSC_FIRST_PAGE);
    expect(page.items.length).toBeGreaterThanOrEqual(HSC_FIRST_PAGE - BLOCK.length + 1);
    expect(page.nextCursor).not.toBeNull();
    expect(page.chapter.questionCount).toBe(PUBLIC_IN_C1);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toHaveLength(PUBLIC_IN_C1);
    expect(new Set(codes)).toEqual(new Set([...PUBLIC_MCQ.map((n) => mcqCode(n)), cqCode]));
    // only page 1 is in the HTML; the rest arrives through the API
    for (const i of page.items) expect(w.parts.html).toContain(`href="/q/${i.publicCode}"`);
    const later = codes.slice(page.items.length);
    expect(later.length).toBeGreaterThan(0);
    for (const c of later) expect(w.parts.html).not.toContain(`href="/q/${c}"`);
    expect(w.parts.html).toContain('data-testid="topic-chips"');

    // K.7 head: clean canonical path, readable title, indexable; no public code in visible names
    const meta = JSON.parse(w.parts.metadata) as {
      title: string;
      alternates: { canonical: string };
      robots?: unknown;
    };
    expect(meta.alternates.canonical).toBe('/hsc/physics/p1/c1');
    expect(meta.robots).toBeUndefined();
    expect(w.parts.jsonLd).toContain('"BreadcrumbList"');
    const h1 = w.parts.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '';
    expect(h1.length).toBeGreaterThan(0);
    for (const c of codes) {
      expect(h1).not.toContain(c);
      expect(meta.title).not.toContain(c);
    }
  });

  it('draft, sample and examOnly are neither listed nor counted', async () => {
    const page = (await loadHscChapterPage(prisma, C1))!;
    const { codes } = await walkMore(C1, page);
    for (const n of [DRAFT, SAMPLE, EXAM_ONLY]) {
      expect(codes, String(n)).not.toContain(mcqCode(n));
      expect(chapterWire(page).parts.html).not.toContain(mcqCode(n));
    }
  });

  it('a passage block is whole: its members come consecutively, the passage text once per page', async () => {
    const page = (await loadHscChapterPage(prisma, C1))!;
    const { codes } = await walkMore(C1, page);
    const at = BLOCK.map((n) => codes.indexOf(mcqCode(n)));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect(at).toEqual([at[0]!, at[0]! + 1, at[0]! + 2]);
    // the whole block lands on one page (page 1 holds 10 or fewer to keep it whole)
    const firstCodes = page.items.map((i) => i.publicCode);
    const onFirst = BLOCK.filter((n) => firstCodes.includes(mcqCode(n))).length;
    expect([0, BLOCK.length]).toContain(onFirst);
    if (onFirst) {
      const html = chapterWire(page).parts.html;
      expect(html.split('data-testid="chapter-passage"').length - 1).toBe(1);
      expect(html.split('নিচের উদ্দীপকটি পড়ো').length - 1).toBe(1);
    }
  });

  it('PUB-12 topic page and its chips; unknown topics, chapters and bad slugs are 404', async () => {
    const page = await loadHscChapterPage(prisma, KE);
    expect(page?.topic?.slug).toBe('kinetic-energy');
    expect(page?.topic?.questionCount).toBe(PUBLIC_IN_C1);
    const w = chapterWire(page!);
    expectClean('topic', w.parts);
    expect(w.head.path).toBe('/hsc/physics/p1/c1/kinetic-energy');
    expect(w.head.index).toBe(true);
    const { codes } = await walkMore(KE, page!);
    expect(codes).toHaveLength(PUBLIC_IN_C1);

    for (const p of [
      { ...C1, topic: 'nope' },
      { ...C1, chapter: 'c9' },
      { ...C1, paper: 'p2' },
      { ...C1, paper: 'single' }, // physics has numbered papers
      { ...C1, subject: 'Physics' },
      { ...C1, chapter: '../c1' },
      { ...ICT, paper: 'ict-only' }, // the one paper's own slug is not a second URL
    ])
      expect(await loadHscChapterPage(prisma, p), JSON.stringify(p)).toBeNull();
    for (const bad of ['x', '!!!', 'eyJzIjoxfQ'])
      expect(await loadHscChapterMore(prisma, C1, bad), bad).toBeNull();
  });

  it('empty chapter: honest empty state, not indexed, no stems', async () => {
    const page = await loadHscChapterPage(prisma, C2);
    expect(page?.items).toEqual([]);
    expect(page?.nextCursor).toBeNull();
    const w = chapterWire(page!);
    expectClean('c2', w.parts);
    expect(w.head.index).toBe(false);
    expect(w.parts.metadata).toContain('"index":false');
    expect(w.parts.html).toContain(H.emptyChapter);
    expect(w.parts.html).not.toContain('data-testid="chapter-question"');
  });

  it('PUB-08…PUB-10 lists: counts, empty chapter hint, `single` for a one-paper subject, no answers', async () => {
    const subjects = await loadHscSubjectsPage(prisma);
    expect(subjects?.items.map((s) => s.slug)).toEqual(expect.arrayContaining(['physics', 'ict']));
    const papers = await loadHscPapersPage(prisma, { subject: 'physics' });
    expect(papers?.items.map((p) => p.slug)).toEqual(['p1']);
    const chapters = await loadHscChaptersPage(prisma, { subject: 'physics', paper: 'p1' });
    expect(chapters?.items.map((c) => [c.slug, c.questionCount])).toEqual([
      ['c1', PUBLIC_IN_C1],
      ['c2', 0],
    ]);
    const ictPapers = await loadHscPapersPage(prisma, { subject: 'ict' });
    expect(ictPapers?.items.map((p) => p.slug)).toEqual(['single']);
    const ictChapters = await loadHscChaptersPage(prisma, { subject: 'ict', paper: 'single' });
    expect(ictChapters?.items.map((c) => c.slug)).toEqual(['ict-c1']);
    expect(await loadHscChaptersPage(prisma, { subject: 'ict', paper: 'ict-only' })).toBeNull();
    expect(await loadHscPapersPage(prisma, { subject: 'chemistry' })).toBeNull();

    const renders = [
      [hscSubjectsHead(t), createElement(HscSubjectsPageView, { data: subjects!, jsonLd: null })],
      [
        hscPapersHead(papers!, t),
        createElement(HscPapersPageView, { data: papers!, jsonLd: null }),
      ],
      [
        hscChaptersHead(chapters!, t),
        createElement(HscChaptersPageView, { data: chapters!, jsonLd: null }),
      ],
      [
        hscPapersHead(ictPapers!, t),
        createElement(HscPapersPageView, { data: ictPapers!, jsonLd: null }),
      ],
      [
        hscChaptersHead(ictChapters!, t),
        createElement(HscChaptersPageView, { data: ictChapters!, jsonLd: null }),
      ],
    ] as const;
    for (const [head, el] of renders) {
      const parts = {
        html: renderToStaticMarkup(el),
        metadata: JSON.stringify(boardMetadata(head, ORIGIN, t)),
        jsonLd: boardJsonLd(head, ORIGIN) ?? '',
      };
      expectClean(head.path, parts);
      for (const text of Object.values(parts)) {
        expect(text, head.path).not.toContain('একক পত্র');
        expect(text, head.path).not.toContain('ict-only');
      }
    }
    expect(renderToStaticMarkup(renders[2][1])).toContain(H.notAdded);
    expect(renderToStaticMarkup(renders[3][1])).toContain('href="/hsc/ict/single"');
  });

  it('ICT chapter page: `single` path, the subject as the paper name, no answers', async () => {
    const page = await loadHscChapterPage(prisma, ICT);
    expect(page?.items.map((i) => i.publicCode)).toEqual([ictCode]);
    const w = chapterWire(page!);
    expectClean('ict', w.parts);
    expect(w.head.path).toBe('/hsc/ict/single/ict-c1');
    for (const part of ['html', 'metadata', 'jsonLd'] as const)
      expect(w.parts[part], part).not.toContain('একক পত্র');
  });

  it('sitemaps: per-subject files, only public pages and questions, no answer content', async () => {
    const files = await sitemapFiles(prisma);
    expect(files).toEqual(
      expect.arrayContaining([
        'pages.xml',
        'physics.xml',
        'physics-q1.xml',
        'ict.xml',
        'ict-q1.xml',
      ]),
    );
    const all: string[] = [];
    for (const name of files!) {
      const urls = await sitemapFileUrls(prisma, name);
      expect(urls, name).not.toBeNull();
      const xml = urlsetXml(ORIGIN, urls!);
      expectClean(name, { xml });
      all.push(...urls!.map((u) => u.path));
    }
    for (const n of [DRAFT, SAMPLE, EXAM_ONLY])
      expect(all, String(n)).not.toContain(`/q/${mcqCode(n)}`);
    for (const n of PUBLIC_MCQ) expect(all).toContain(`/q/${mcqCode(n)}`);
    expect(all).toContain(`/q/${cqCode}`);
    expect(all).toContain(`/q/${ictCode}`);
    expect(all).toEqual(
      expect.arrayContaining(['/hsc', '/about', '/hsc/physics/p1/c1/kinetic-energy']),
    );
    expect(all).toContain('/hsc/ict/single/ict-c1');
    expect(all).toContain('/board/dhaka/2025/physics/p1/mcq');
    // empty pages are noindex, so they are not in the sitemap either
    expect(all).not.toContain('/hsc/physics/p1/c2');
    expect(all.some((p) => p.includes('ict-only'))).toBe(false);
    expect(new Set(all.filter((p) => p.startsWith('/q/'))).size).toBe(
      all.filter((p) => p.startsWith('/q/')).length,
    );
    for (const bad of ['chemistry.xml', 'physics-q2.xml', 'x.txt'])
      expect(await sitemapFileUrls(prisma, bad), bad).toBeNull();
  });
});
