import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it } from 'vitest';
import { QuestionPageView } from '@/components/student/question-page-view';
import { toQuestionIslandProps } from '@/dto/public/questions';
import { getDict } from '@/i18n';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { loadGolden, type GoldenDoc } from '@/lib/golden/load';
import { goldenAcademicWorld, uploadGolden } from '@/lib/golden/test-world';
import { commit, prisma, resetWorld, wipe } from '@/lib/imports/test-support';
import {
  BLOCK,
  DRAFT,
  EXAM_ONLY,
  MARK,
  PLAIN,
  SAMPLE,
  buildPublicWorld,
} from '@/lib/public-test-world';
import {
  buildQuestionJsonLd,
  buildQuestionMetadata,
  loadQuestionDescription,
  loadQuestionPage,
} from './question-page';
import { revealQuestion, type RevealCaller } from './reveal/reveal';

// PRD N.7 public-page leak test for PUB-07 `/q/[publicCode]` (K.7, L.2). For each page: the SSR HTML of the page's
// own element tree (QuestionPageView: JSON-LD script, shell, side column, client screen), the island props that
// cross into client components (the RSC payload), and the OpenGraph/Twitter metadata, all built from the real
// database by the page's own functions, then searched for answer content. Two worlds: the small marker world (every
// answer string carries "GOLD-") and the Golden Dataset, where the search terms are the exact answer HTML the reveal
// API returns for the same question (the positive control: the answers exist, the page does not send them).
// This checks rendered component output, not an HTTP response; the CI gallery and flows exercise the served pages.
const ORIGIN = 'https://example.test';
const t = getDict('bn');

/** Data field names that only answer-bearing DTOs use (UI label keys like `correct` are copy, not data). */
const ANSWER_FIELDS =
  /"(correctPosition|isCorrect|answerHtml|answers|noteHtml|optionNotes|conceptHtml|reasoningHtml|misconceptionHtml|explanation|correctOption|answerKey|aiAssisted)"/;
const ANSWER_ATTRS =
  /correctPosition|isCorrect|answerHtml|noteHtml|conceptHtml|reasoningHtml|misconceptionHtml|optionNotes|correctOption|answerKey/;

afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

/** Everything `/q/[code]` puts on the wire, rendered exactly as the page renders it. */
async function wire(code: string) {
  const page = await loadQuestionPage(prisma, code);
  if (!page) throw new Error(`not public: ${code}`);
  const jsonLd = buildQuestionJsonLd(page, ORIGIN, t);
  const html = renderToStaticMarkup(createElement(QuestionPageView, { page, jsonLd }));
  const description = await loadQuestionDescription(prisma, page.question.publicCode);
  const metadata = JSON.stringify(buildQuestionMetadata(page, description, ORIGIN, t));
  const props = JSON.stringify(toQuestionIslandProps(page));
  return { page, parts: { html, props, metadata, jsonLd: jsonLd ?? '' } };
}

function expectNoAnswerShape(code: string, w: Awaited<ReturnType<typeof wire>>) {
  for (const [part, text] of Object.entries(w.parts))
    expect(text, `${code} ${part}`).not.toMatch(ANSWER_FIELDS);
  expect(w.parts.html, `${code} html`).not.toMatch(ANSWER_ATTRS);
  expect(w.parts.jsonLd).not.toMatch(/acceptedAnswer|suggestedAnswer|"Question"/);
}

const asUser = (user: AuthUser): RevealCaller => ({ user, guest: null, ipScopeKey: 'ip-a' });

describe('N.7 /q/[publicCode]: marker world', () => {
  let mcqCode: (n: number) => string;
  let cqCode: string;
  let student: AuthUser;

  it('builds the world', async () => {
    ({ mcqCode, cqCode } = await buildPublicWorld());
    student = await makeUser(prisma, { roles: ['STUDENT'] });
  });

  const expectClean = (code: string, w: Awaited<ReturnType<typeof wire>>) => {
    for (const [part, text] of Object.entries(w.parts))
      expect(text, `${code} ${part}`).not.toContain(MARK);
    expectNoAnswerShape(code, w);
  };

  it('plain MCQ: stem, options, "Appeared in", Bengali OG and breadcrumbs, no answer', async () => {
    const code = mcqCode(PLAIN[2] as number);
    const w = await wire(code);
    expectClean(code, w);
    expect(w.page.question.options).toHaveLength(4);
    expect(w.parts.html).toContain(code);
    expect(w.parts.html).toContain('data-testid="appeared-in"');
    expect(w.parts.html).toContain('application/ld+json');
    expect(w.parts.html).toContain(t.student.question.reveal);
    expect(w.parts.jsonLd).toContain('"BreadcrumbList"');
    expect(w.parts.metadata).toContain(`/q/${code}`);
    // The code lives in the URL and the small reference only: never in a heading, the top bar or a title.
    const h1 = w.parts.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '';
    expect(h1.length).toBeGreaterThan(0);
    expect(h1).not.toContain(code);
    const topBar = w.parts.html.match(/<header[\s\S]*?<\/header>/)?.[0] ?? '';
    expect(topBar.length).toBeGreaterThan(0);
    expect(topBar).not.toContain(code);
    const meta = JSON.parse(w.parts.metadata) as { title: string; openGraph: { title: string } };
    expect(meta.title).not.toContain(code);
    expect(meta.openGraph.title).not.toContain(code);
    expect(w.parts.jsonLd).not.toMatch(new RegExp(`"name":"[^"]*${code}`));
    expect(w.parts.html).toContain(`কোড: ${code}`);
  });

  it('P2-S4: personal state (status dot, bookmark, mistake) never reaches the public HTML or its props', async () => {
    const code = mcqCode(PLAIN[4] as number);
    const before = await wire(code);
    const q = await prisma.question.findUniqueOrThrow({ where: { publicCode: code } });
    await prisma.bookmark.create({ data: { userId: student.id, questionId: q.id } });
    await prisma.userQuestionState.create({
      data: {
        userId: student.id,
        questionId: q.id,
        firstSeenAt: new Date(),
        attempts: 1,
        lastWasCorrect: false,
      },
    });
    await prisma.mistakeEntry.create({
      data: {
        userId: student.id,
        questionId: q.id,
        firstWrongAt: new Date(),
        lastWrongAt: new Date(),
        lastSource: 'PRACTICE',
      },
    });
    const after = await wire(code);
    // The page is the same bytes for everyone: a bookmarked, answered-wrong question renders identically.
    expect(after.parts).toEqual(before.parts);
    expect(after.parts.html).not.toMatch(
      /data-testid="status-dot"|data-status=|aria-pressed="true"/,
    );
    expect(after.parts.html).not.toContain(student.id);
    // The bookmark button is there for everyone, in its neutral (not saved) state.
    expect(after.parts.html).toContain('data-testid="bookmark-button"');
    expect(after.parts.html).toContain('aria-pressed="false"');
    await prisma.mistakeEntry.deleteMany({ where: { userId: student.id } });
    await prisma.userQuestionState.deleteMany({ where: { userId: student.id } });
    await prisma.bookmark.deleteMany({ where: { userId: student.id } });
  });

  it('stimulus block members: shared passage and siblings, no answer', async () => {
    for (const n of BLOCK) {
      const code = mcqCode(n);
      const w = await wire(code);
      expectClean(code, w);
      expect(w.page.question.stimulus).not.toBeNull();
      expect(w.page.stimulusSiblings).toHaveLength(BLOCK.length - 1);
    }
  });

  it('CQ: prompts and marks only', async () => {
    const w = await wire(cqCode);
    expectClean(cqCode, w);
    expect(w.page.question.subQuestions.map((s) => s.label)).toEqual(['KA', 'KHA', 'GA', 'GHA']);
  });

  it('positive control: the same questions reveal GOLD- answers through the API path', async () => {
    for (const code of [mcqCode(PLAIN[2] as number), mcqCode(BLOCK[0] as number), cqCode]) {
      const r = await revealQuestion(prisma, code, asUser(student));
      expect(r.status, code).toBe(200);
      expect(JSON.stringify(r), code).toContain(MARK);
    }
  });

  it('draft, sample, examOnly, unknown and malformed codes are not pages (404)', async () => {
    const codes = [DRAFT, SAMPLE, EXAM_ONLY].map((n) => mcqCode(n));
    for (const code of [...codes, 'QZZZZZZ', 'not a code', '']) {
      expect(await loadQuestionPage(prisma, code), code).toBeNull();
      if (code) expect(await loadQuestionDescription(prisma, code), code).toBeNull();
    }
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

describe('N.7 /q/[publicCode]: Golden Dataset', () => {
  const set = loadGolden();

  it('every public question page omits the answer HTML its reveal returns', async () => {
    await resetWorld();
    await goldenAcademicWorld(set);
    // Published, non-sample copies of the set (test database only), so every record gets a public page; examOnly
    // records keep their flag and must stay pageless.
    const doc: GoldenDoc = structuredClone(set.doc);
    for (const r of doc.records) Object.assign(r, { isSample: false, publish: true });
    const dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-n7-'));
    try {
      const batch = await commit(await uploadGolden(set, dir, doc, 'golden-n7.zip'));
      expect(batch.status).toBe('COMMITTED');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    const keys = new Map(doc.records.map((r) => [r.importKey, r]));
    const qs = await prisma.question.findMany({ select: { importKey: true, publicCode: true } });
    expect(qs).toHaveLength(doc.records.length);

    let pages = 0;
    let searched = 0;
    for (const q of qs) {
      const rec = keys.get(q.importKey ?? '');
      if (rec?.examOnly) {
        expect(await loadQuestionPage(prisma, q.publicCode), q.publicCode).toBeNull();
        continue;
      }
      const w = await wire(q.publicCode);
      pages++;
      expectNoAnswerShape(q.publicCode, w);
      const r = await revealQuestion(prisma, q.publicCode, asUser(student));
      expect(r.status, q.publicCode).toBe(200);
      // An answer string that is also legitimately public (e.g. a note equal to an option) is not a leak.
      const publicText = JSON.stringify(w.page);
      const needles = answerStrings(r).filter((s) => s.length >= 12 && !publicText.includes(s));
      for (const needle of needles) {
        searched++;
        for (const [part, text] of Object.entries(w.parts))
          expect(text.includes(needle), `${q.publicCode} ${part}: ${needle.slice(0, 60)}`).toBe(
            false,
          );
      }
    }
    expect(pages).toBeGreaterThan(0);
    expect(searched).toBeGreaterThan(pages); // the control: real answer content was searched for
  });
});
