import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as em from '@/preview/exam-mocks';
import { StudentShell } from '@/components/layout/student-shell';
import { studentCopyByLang } from '@/components/student/copy';
import { ExamResultScreen } from './result-screen';
import { ExamReviewScreen } from './review-screen';
import { LiveExamPageView } from './live/page-view';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  usePathname: () => '/exams',
}));

// STU-06 renders and ships no answer data (PRD N.7, the browser-bundle half of the exam leak test), and STU-07/08
// render their states. Server-side rendering of the same element trees the routes send.

const live = (preview: Parameters<typeof LiveExamPageView>[0]['preview']) =>
  renderToStaticMarkup(
    createElement(LiveExamPageView, { attemptId: em.MOCK_ATTEMPT_ID, lang: 'bn', preview }),
  );

describe('live exam runner: no answers in the page or its source', () => {
  it('the client-side source of the runner never names correctness or explanations', () => {
    const dir = path.join(__dirname, 'live');
    const files = readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts'));
    expect(files.length).toBeGreaterThan(4);
    for (const f of files) {
      const src = readFileSync(path.join(dir, f), 'utf8');
      for (const bad of [
        'isCorrect',
        'correctIndex',
        'correctPosition',
        'awardedMarks',
        'explanationHtml',
        'conceptHtml',
        'dto/exam/result',
        'McqAnswerKey',
      ])
        expect(src, `${f} must not contain ${bad}`).not.toContain(bad);
    }
  });

  it('the rendered question has radio options and no correctness marker', () => {
    const h = live({ view: 'run', attempt: em.MOCK_ATTEMPT });
    expect(h).toContain('role="radiogroup"');
    expect(h).toContain('data-testid="exam-timer"');
    expect(h).not.toContain('data-correct');
    expect(h).not.toContain('নমুনা ধারণা');
    expect(h).not.toContain('<nav aria-label="Student"'); // no student bottom nav in the exam chrome
  });

  it('the grid and submit sheets render the counts', () => {
    expect(live({ view: 'run', attempt: em.MOCK_ATTEMPT, sheet: 'grid' })).toContain(
      'data-testid="exam-grid"',
    );
    expect(live({ view: 'run', attempt: em.MOCK_ATTEMPT, sheet: 'submit' })).toContain(
      'data-testid="submit-counts"',
    );
  });

  it('the device sheet is shown for another active device, and superseded has its own screen', () => {
    expect(live({ view: 'run', attempt: em.MOCK_ATTEMPT_OTHER_DEVICE })).toContain(
      'data-testid="device-sheet"',
    );
    expect(live({ view: 'superseded', attempt: em.MOCK_ATTEMPT })).toContain(
      'data-testid="exam-superseded"',
    );
  });

  it('the clock shows Latin digits and the warning state at five minutes', () => {
    const h = live({ view: 'run', attempt: em.MOCK_ATTEMPT, left: 245 });
    expect(h).toMatch(/data-testid="exam-timer"[^>]*>.*04:05/);
    expect(h).toContain('text-warning-text');
  });
});

describe('result and review screens', () => {
  const wrap = (el: ReturnType<typeof createElement>) =>
    renderToStaticMarkup(
      createElement(StudentShell, {
        copy: studentCopyByLang(),
        lang: 'bn',
        pathname: '/exams',
        children: el,
      }),
    );

  it('result shows the score and the chapter breakdown', () => {
    const h = wrap(
      createElement(ExamResultScreen, { attemptId: em.MOCK_ATTEMPT_ID, preview: em.MOCK_RESULT }),
    );
    expect(h).toContain('data-testid="result-score"');
    expect(h).toContain('২১.৫/২৫');
  });

  it('result waiting state shows no score', () => {
    const h = wrap(
      createElement(ExamResultScreen, {
        attemptId: em.MOCK_ATTEMPT_ID,
        preview: {
          state: 'WAITING',
          attemptId: em.MOCK_ATTEMPT_ID,
          examTitle: 'x',
          releaseAt: '2026-03-14T04:00:00.000Z',
        },
      }),
    );
    expect(h).toContain('data-testid="result-waiting"');
    expect(h).not.toContain('result-score');
  });

  it('review marks the correct option and lists explanations', () => {
    const h = wrap(
      createElement(ExamReviewScreen, {
        attemptId: em.MOCK_ATTEMPT_ID,
        preview: { page: em.MOCK_REVIEW },
      }),
    );
    expect(h).toContain('data-correct="true"');
    expect(h).toContain('data-testid="review-item"');
  });
});
