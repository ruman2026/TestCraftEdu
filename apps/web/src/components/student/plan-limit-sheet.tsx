'use client';

import Link from 'next/link';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { PlanLimitBody } from '@/dto/plans/limit';
import { fmt, formatCount, type Lang } from '@/i18n';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import type { StudentCopy } from './copy';

/** The title and body of an OV-12 refusal, in the student's language. Counts only: nothing else came with the 409. */
export function planLimitText(
  body: PlanLimitBody,
  lang: Lang,
  c: StudentCopy,
): { title: string; body: string } {
  const t = c.student.plans.limit[body.featureKey];
  return {
    title: t.title,
    body: fmt(t.body, {
      limit: formatCount(body.limit ?? 0, lang),
      used: formatCount(body.used, lang),
    }),
  };
}

const noop = () => undefined;

const DAILY = new Set<PlanLimitBody['featureKey']>([
  'EXAMS_PER_DAY',
  'MISTAKE_PRACTICE_SESSIONS_PER_DAY',
  'PRACTICE_CHECKS_PER_DAY',
]);

/**
 * OV-12 plan limit / upgrade (UI_PAGE_INVENTORY B.2, PRD I.2): a dismissible bottom sheet on mobile, a centred dialog on
 * desktop. "প্রিমিয়াম দেখো" goes to PUB-14; the ghost button is "কাল আবার" for a daily limit. Never a wall: closing it
 * leaves the student where they were, and nothing they own is hidden or deleted.
 */
export function PlanLimitSheet({
  body,
  lang,
  c,
  onClose = noop,
}: {
  body: PlanLimitBody;
  lang: Lang;
  c: StudentCopy;
  onClose?: () => void;
}) {
  const p = c.student.plans.limit;
  const text = planLimitText(body, lang, c);
  return (
    <Dialog open onClose={onClose} title={text.title} wide>
      <p className="text-ui text-ink-muted" data-testid="plan-limit-body">
        {text.body}
      </p>
      <div className="flex flex-col gap-3" data-testid="sheet-plan-limit">
        <Link href={STUDENT_ROUTES.pricing} className={buttonClass('primary', true)}>
          {p.ctaPricing}
        </Link>
        {body.featureKey === 'BOOKMARK_MAX' && (
          <Link href={STUDENT_ROUTES.bookmarks} className={buttonClass('secondary', true)}>
            {c.student.personal.bookmark.limitManage}
          </Link>
        )}
        <Button variant="ghost" fullWidth onClick={onClose}>
          {DAILY.has(body.featureKey) ? p.tomorrow : p.ok}
        </Button>
      </div>
    </Dialog>
  );
}
