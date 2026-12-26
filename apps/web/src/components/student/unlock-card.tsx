'use client';

import { fmt, formatCount } from '@/i18n';
import { LinkButton } from '@/components/ui/button';
import { LockIcon } from '@/components/ui/icons';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useStudent } from './student-context';

/**
 * The free-preview wall of a chapter or topic list (P2-S10a): a plain card where the next question would be, with the
 * number of questions left and one way forward. Not a modal and not blocking: the stems above stay readable, and the
 * page keeps working.
 */
export function UnlockCard({ remaining }: { remaining: number }) {
  const { lang, c } = useStudent();
  const t = c.student.hsc.locked;
  return (
    <section
      aria-labelledby="unlock-title"
      className="flex flex-col items-start gap-3 rounded-card border border-hairline bg-tint p-4"
      data-testid="unlock-card"
    >
      <div className="flex items-center gap-2">
        <LockIcon size={20} className="shrink-0 text-ink-muted" />
        <h2 id="unlock-title" className="text-section text-ink">
          {fmt(t.title, { n: formatCount(remaining, lang) })}
        </h2>
      </div>
      <p className="text-ui text-ink-muted">{t.body}</p>
      <LinkButton href={STUDENT_ROUTES.pricing} variant="primary">
        {t.cta}
      </LinkButton>
    </section>
  );
}
