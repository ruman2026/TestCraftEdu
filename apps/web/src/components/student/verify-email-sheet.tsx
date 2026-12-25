'use client';

import { useState } from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useOnline } from '@/lib/use-online';
import { useStudent } from './student-context';

/**
 * OV-13 Verify email (UI_PAGE_INVENTORY B.2, PRD I.3): a payment needs a verified email. "আবার ইমেইল পাঠাও" asks for a new
 * link (3 an hour per account, the same limit as AUTH-05) and answers in place, so the student keeps their checkout.
 * Dismissible; the checkout form stays filled in behind it.
 */
export type VerifyPhase = 'idle' | 'sending' | 'sent' | 'rate-limited' | 'failed';

const noop = () => undefined;

export function VerifyEmailSheet({
  onClose = noop,
  initial = 'idle',
}: {
  /** Gallery sheets omit it (a function cannot cross from the server-rendered gallery). */
  onClose?: () => void;
  /** Gallery only: open in a given state. */
  initial?: VerifyPhase;
}) {
  const { c } = useStudent();
  const t = c.student.plans.verify;
  const online = useOnline();
  const [phase, setPhase] = useState<VerifyPhase>(initial);

  const send = async () => {
    setPhase('sending');
    try {
      const res = await fetch('/api/me/verification/resend', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      setPhase(res.status === 429 ? 'rate-limited' : res.ok ? 'sent' : 'failed');
    } catch {
      setPhase('failed');
    }
  };

  return (
    <Dialog open onClose={onClose} title={t.title} wide>
      <p className="text-ui text-ink-muted">{t.body}</p>
      <div className="flex flex-col gap-3" data-testid="sheet-verify-email">
        {phase === 'sent' && <Banner tone="success">{t.sent}</Banner>}
        {phase === 'sent' && <p className="text-caption text-ink-muted">{t.done}</p>}
        {phase === 'rate-limited' && <Banner tone="warning">{t.rateLimited}</Banner>}
        {phase === 'failed' && <Banner tone="error">{t.failed}</Banner>}
        {!online && <Banner tone="offline">{t.offline}</Banner>}
        <Button
          fullWidth
          loading={phase === 'sending'}
          loadingLabel={c.common.working}
          disabled={!online || phase === 'sent'}
          onClick={() => void send()}
        >
          {t.send}
        </Button>
        <Button variant="ghost" fullWidth onClick={onClose}>
          {t.close}
        </Button>
      </div>
    </Dialog>
  );
}
