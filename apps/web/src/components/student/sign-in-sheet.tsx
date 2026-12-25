'use client';

import { buttonClass, LinkButton } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { GoogleIcon } from '@/components/ui/icons';
import type { StudentCopy } from './copy';

/**
 * OV-09 (guest limit reached) and OV-10 (login prompt, e.g. a guest asks for a CQ answer): one dismissible bottom
 * sheet on mobile, a 480 px centred dialog on desktop (UI_PAGE_INVENTORY B.2, PRD K.3/K.4). Never a wall: closing it
 * leaves the student reading. Google is primary; email goes to the sign-in page (no sign-up page exists yet).
 * `next` brings the student back to the same question with the action done.
 */
export function SignInSheet({
  kind,
  c,
  next,
  onClose,
  googleAction,
}: {
  /** OV-09 guest limit; OV-10 login prompt for a CQ answer, or for My Mistakes / Bookmarks practice (STU-01). */
  kind: 'guest-limit' | 'login-required' | 'login-practice' | 'login-exam' | 'login-premium';
  c: StudentCopy;
  next: string;
  onClose: () => void;
  /** The Google sign-in server action; absent in the preview gallery. */
  googleAction?: (formData: FormData) => void | Promise<void>;
}) {
  const copy =
    kind === 'guest-limit'
      ? c.student.guestLimit
      : kind === 'login-practice'
        ? c.student.practice.login
        : kind === 'login-exam'
          ? c.student.exams.loginPrompt
          : kind === 'login-premium'
            ? { title: c.student.plans.pricing.loginTitle, body: c.student.plans.pricing.loginBody }
            : c.student.loginPrompt;
  const s = c.student.sheet;
  return (
    <Dialog open onClose={onClose} title={copy.title} wide>
      <p className="text-ui text-ink-muted">{copy.body}</p>
      <div className="flex flex-col gap-3" data-testid={`sheet-${kind}`}>
        <form action={googleAction}>
          <input type="hidden" name="next" value={next} />
          <button
            type={googleAction ? 'submit' : 'button'}
            className={buttonClass('primary', true)}
          >
            <span className="flex size-6 items-center justify-center rounded-pill bg-surface">
              <GoogleIcon size={16} />
            </span>
            {s.google}
          </button>
        </form>
        <LinkButton href={`/login?next=${encodeURIComponent(next)}`} variant="secondary" fullWidth>
          {s.email}
        </LinkButton>
        <button type="button" onClick={onClose} className={buttonClass('ghost', true)}>
          {s.later}
        </button>
      </div>
    </Dialog>
  );
}
