import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as em from '@/preview/exam-mocks';
import { shouldNotifyClose } from '@/components/ui/dialog-close';
import { LiveExamPageView } from './page-view';
import { sheetAfterClose, sheetAfterGridSubmit, type ExamSheet } from './sheets';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  usePathname: () => '/exams',
}));

// P2-S7 carry-over fix: OV-15 "জমা দাও" must hand over to OV-16. The bug: the grid <dialog> is closed by the parent and
// its (asynchronous) native close event called onClose, which reset the state to "none" and closed OV-16 at once.

describe('OV-15 -> OV-16 hand-over', () => {
  it('"জমা দাও" in the grid opens the submit confirmation', () => {
    expect(sheetAfterGridSubmit('grid')).toBe('submit');
  });

  it("the grid's late close event no longer closes the submit sheet", () => {
    let sheet: ExamSheet = 'grid';
    sheet = sheetAfterGridSubmit(sheet); // tap "জমা দাও"
    sheet = sheetAfterClose(sheet, 'grid'); // the grid dialog's close event arrives afterwards
    expect(sheet).toBe('submit');
  });

  it('a close from the sheet that is open still closes it (Esc, backdrop, ফিরে যাও)', () => {
    expect(sheetAfterClose('grid', 'grid')).toBe('none');
    expect(sheetAfterClose('submit', 'submit')).toBe('none');
    expect(sheetAfterClose('leave', 'leave')).toBe('none');
  });

  it('a Dialog only reports a close the user caused, never one its parent asked for', () => {
    expect(shouldNotifyClose(true)).toBe(true); // Esc / backdrop while still open
    expect(shouldNotifyClose(false)).toBe(false); // closed by the parent: stay silent
  });

  it('the rendered grid carries the submit button and the OV-16 sheet is in the same runner', () => {
    const h = renderToStaticMarkup(
      createElement(LiveExamPageView, {
        attemptId: em.MOCK_ATTEMPT_ID,
        lang: 'bn',
        preview: { view: 'run', attempt: em.MOCK_ATTEMPT, sheet: 'grid' },
      }),
    );
    expect(h).toContain('data-testid="grid-submit"');
    expect(h).toContain('data-testid="exam-grid"');
    expect(h).toContain('data-testid="submit-counts"');
  });
});
