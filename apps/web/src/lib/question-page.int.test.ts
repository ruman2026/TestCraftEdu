import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { QuestionAside, QuestionScreen } from '@/components/student/question-screen';
import { toQuestionIslandProps, type QuestionPageDTO } from '@/dto/public/questions';
import { getDict } from '@/i18n';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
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
  topBarTitle,
} from './question-page';
import { revealQuestion } from './reveal/reveal';

// PRD N.7 public-page leak test for PUB-07 `/q/[publicCode]` (K.7, L.2): everything the page sends — SSR HTML of the
// shell, screen and aside, the serialized island props (the RSC payload), OpenGraph/Twitter metadata and JSON-LD —
// is built by the page's own functions from the real database and searched for answer content. Every answer string
// in the world carries "GOLD-"; the positive control proves the same questions do have answers to leak.
const ORIGIN = 'https://example.test';
const t = getDict('bn');

/** Data field names that only answer-bearing DTOs use (UI label keys like `correct` are copy, not data). */
const ANSWER_FIELDS =
  /"(correctPosition|isCorrect|answerHtml|answers|noteHtml|optionNotes|conceptHtml|reasoningHtml|misconceptionHtml|explanation|correctOption|answerKey|aiAssisted)"/;
const ANSWER_ATTRS =
  /correctPosition|isCorrect|answerHtml|noteHtml|conceptHtml|reasoningHtml|misconceptionHtml|optionNotes|correctOption|answerKey/;

let mcqCode: (n: number) => string;
let cqCode: string;

beforeAll(async () => {
  ({ mcqCode, cqCode } = await buildPublicWorld());
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

/** Everything `/q/[code]` puts on the wire, rendered exactly as the page does. */
async function wire(code: string) {
  const page = await loadQuestionPage(prisma, code);
  if (!page) throw new Error(`not public: ${code}`);
  const props = toQuestionIslandProps(page);
  const html = renderToStaticMarkup(
    createElement(StudentShell, {
      copy: studentCopyByLang(),
      title: byLang((d) => topBarTitle(page, d)),
      showBack: true,
      pathname: `/q/${code}`,
      aside: createElement(QuestionAside, { aside: props.aside }),
      children: createElement(QuestionScreen, { page: props.screen }),
    }),
  );
  const description = await loadQuestionDescription(prisma, page.question.publicCode);
  const metadata = JSON.stringify(buildQuestionMetadata(page, description, ORIGIN, t));
  const jsonLd = buildQuestionJsonLd(page, ORIGIN, t) ?? '';
  return { page, props: JSON.stringify(props), html, metadata, jsonLd };
}

function expectClean(code: string, w: Awaited<ReturnType<typeof wire>>) {
  for (const [part, text] of Object.entries({
    html: w.html,
    props: w.props,
    metadata: w.metadata,
    jsonLd: w.jsonLd,
  })) {
    expect(text, `${code} ${part}`).not.toContain(MARK);
    expect(text, `${code} ${part}`).not.toMatch(ANSWER_FIELDS);
  }
  expect(w.html, `${code} html attrs`).not.toMatch(ANSWER_ATTRS);
  expect(w.jsonLd).not.toMatch(/acceptedAnswer|suggestedAnswer|"Question"/);
}

describe('N.7: /q/[publicCode] sends no answers', () => {
  it('plain MCQ: HTML, island props, OpenGraph and JSON-LD carry stem and options but no answer', async () => {
    const code = mcqCode(PLAIN[2] as number);
    const w = await wire(code);
    expectClean(code, w);
    expect(w.page.question.options).toHaveLength(4);
    expect(w.html).toContain(code);
    expect(w.html).toContain('data-testid="appeared-in"');
    expect(w.html).toContain('উত্তর দেখো');
    expect(w.jsonLd).toContain('"BreadcrumbList"');
    expect(w.metadata).toContain(`/q/${code}`);
  });

  it('stimulus block member: shared passage and siblings, still no answer', async () => {
    for (const n of BLOCK) {
      const code = mcqCode(n);
      const w = await wire(code);
      expectClean(code, w);
      expect(w.page.question.stimulus).not.toBeNull();
      expect(w.page.stimulusSiblings.length).toBe(BLOCK.length - 1);
    }
  });

  it('CQ: prompts and marks only; per-part answer buttons, no answer text', async () => {
    const w = await wire(cqCode);
    expectClean(cqCode, w);
    expect(w.page.question.subQuestions.map((s) => s.label)).toEqual(['KA', 'KHA', 'GA', 'GHA']);
  });

  it('positive control: the same questions reveal GOLD- answers through the API path', async () => {
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    const caller = { user: student, guest: null, ipScopeKey: 'ip-a' };
    const mcq = await revealQuestion(prisma, mcqCode(PLAIN[2] as number), caller);
    expect(JSON.stringify(mcq)).toContain(MARK);
    const cq = await revealQuestion(prisma, cqCode, caller);
    expect(JSON.stringify(cq)).toContain(MARK);
  });

  it('draft, sample, examOnly, unknown and malformed codes are not pages (404)', async () => {
    const codes = [DRAFT, SAMPLE, EXAM_ONLY].map((n) => mcqCode(n));
    for (const code of [...codes, 'QZZZZZZ', 'not a code', '']) {
      const page: QuestionPageDTO | null = await loadQuestionPage(prisma, code);
      expect(page, code).toBeNull();
      if (code) expect(await loadQuestionDescription(prisma, code), code).toBeNull();
    }
  });
});
