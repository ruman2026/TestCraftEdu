'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Drawer } from '@/components/ui/drawer';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import type { Dict } from '@/i18n';
import { rejectionReasonEnum } from '@/dto/admin/payments';
import { commandError, NoteField, type CommandResponse } from './shared';

// OV-33 (grant / revoke membership), OV-36 approve, OV-37 reject, OV-38 edit pending (drawer), OV-39 reopen, OV-40 reverse.
// Each overlay owns its fields and error line, calls an optional `onSubmit` that returns a CommandResponse (the server
// action or an API call), and closes itself only on success. Server actions authorize again; nothing here is a boundary.

interface Common {
  t: Dict;
  open: boolean;
  offline: boolean;
  onClose: () => void;
  /** Gallery: show this error from the start. */
  initialError?: string;
}

function useSubmit<T>(
  t: Dict,
  onSubmit: ((v: T) => Promise<CommandResponse>) | undefined,
  onDone: () => void,
  initialError?: string,
) {
  const [error, setError] = useState(initialError ?? '');
  const [heldId, setHeldId] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const run = async (v: T) => {
    if (!onSubmit) return;
    setWorking(true);
    setError('');
    setHeldId(null);
    try {
      const r = await onSubmit(v);
      if (r.ok) onDone();
      else {
        setError(commandError(t, r.code));
        if (r.heldPaymentId) setHeldId(r.heldPaymentId);
      }
    } catch {
      setError(t.adminPayments.errors.failed);
    } finally {
      setWorking(false);
    }
  };
  return { error, setError, heldId, working, run };
}

function Footer({
  t,
  confirm,
  tone = 'primary',
  working,
  disabled,
  onClose,
}: {
  t: Dict;
  confirm: string;
  tone?: 'primary' | 'destructive';
  working: boolean;
  disabled: boolean;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <Button
        type="submit"
        variant={tone}
        fullWidth
        loading={working}
        loadingLabel={t.adminPayments.overlays.working}
        disabled={disabled}
      >
        {confirm}
      </Button>
      <Button type="button" variant="ghost" fullWidth onClick={onClose}>
        {t.adminPayments.overlays.cancel}
      </Button>
    </div>
  );
}

const ErrorLine = ({ error }: { error: string }) =>
  error ? (
    <Banner tone="error">
      <span data-testid="overlay-error">{error}</span>
    </Banner>
  ) : null;

// ───────── OV-36 ─────────

export function ApproveDialog({
  t,
  open,
  offline,
  onClose,
  onSubmit,
  underpaid,
  initialError,
  initialReason,
}: Common & {
  /** Claimed < expected: a reason is required (PRD I.4). */
  underpaid: boolean;
  initialReason?: string;
  onSubmit?: (v: { overrideReason?: string }) => Promise<CommandResponse>;
}) {
  const o = t.adminPayments.overlays;
  const [reason, setReason] = useState(initialReason ?? '');
  const [touched, setTouched] = useState(false);
  const s = useSubmit(t, onSubmit, onClose, initialError);
  const missing = underpaid && reason.trim().length === 0;
  return (
    <Dialog open={open} onClose={onClose} title={o.approveTitle} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (missing) return;
          void s.run(underpaid ? { overrideReason: reason.trim() } : {});
        }}
      >
        <p className="text-ui text-ink-muted">{o.approveBody}</p>
        {underpaid && (
          <>
            <Banner tone="warning">{o.approveUnder}</Banner>
            <NoteField
              label={o.overrideLabel}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              error={touched && missing ? t.adminPayments.errors.OVERRIDE_REQUIRED : undefined}
            />
          </>
        )}
        <ErrorLine error={s.error} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <Footer
          t={t}
          confirm={o.approveConfirm}
          working={s.working}
          disabled={offline || !onSubmit}
          onClose={onClose}
        />
      </form>
    </Dialog>
  );
}

// ───────── OV-37 ─────────

export function RejectDialog({
  t,
  open,
  offline,
  onClose,
  onSubmit,
  initialError,
}: Common & { onSubmit?: (v: { reason: string; note?: string }) => Promise<CommandResponse> }) {
  const o = t.adminPayments.overlays;
  const [reason, setReason] = useState<string>('TRX_NOT_FOUND');
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const s = useSubmit(t, onSubmit, onClose, initialError);
  const needsNote = reason === 'OTHER' && note.trim().length === 0;
  return (
    <Dialog open={open} onClose={onClose} title={o.rejectTitle} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (needsNote) return;
          void s.run({ reason, ...(note.trim() ? { note: note.trim() } : {}) });
        }}
      >
        <SelectField
          label={o.reasonLabel}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          options={rejectionReasonEnum.options.map((r) => ({
            value: r,
            label: t.adminPayments.reason[r],
          }))}
        />
        <NoteField
          label={o.noteLabel}
          helper={o.noteHelp}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={touched && needsNote ? t.adminPayments.errors.NOTE_REQUIRED : undefined}
        />
        <ErrorLine error={s.error} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <Footer
          t={t}
          confirm={o.rejectConfirm}
          tone="destructive"
          working={s.working}
          disabled={offline || !onSubmit}
          onClose={onClose}
        />
      </form>
    </Dialog>
  );
}

// ───────── OV-38 ─────────

export function EditPaymentDrawer({
  t,
  open,
  offline,
  onClose,
  onSubmit,
  initialError,
  planCode,
  amount,
  plans,
}: Common & {
  planCode: string;
  amount: number;
  plans: readonly { code: string; nameBn: string; priceBdt: number }[];
  onSubmit?: (v: {
    planCode?: string;
    amountBdtClaimed?: number;
    note?: string;
  }) => Promise<CommandResponse>;
}) {
  const o = t.adminPayments.overlays;
  const [plan, setPlan] = useState(planCode);
  const [amt, setAmt] = useState(String(amount));
  const [note, setNote] = useState('');
  const [fieldError, setFieldError] = useState('');
  const s = useSubmit(t, onSubmit, onClose, initialError);
  const submit = () => {
    const n = Number(amt);
    if (!Number.isInteger(n) || n < 1) return setFieldError(t.adminPayments.errors.BAD_REQUEST);
    setFieldError('');
    void s.run({
      ...(plan !== planCode ? { planCode: plan } : {}),
      ...(n !== amount ? { amountBdtClaimed: n } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
  };
  return (
    <Drawer
      open={open}
      onRequestClose={onClose}
      title={o.editTitle}
      closeLabel={t.common.close}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {o.cancel}
          </Button>
          <Button
            onClick={submit}
            disabled={offline || !onSubmit}
            loading={s.working}
            loadingLabel={o.working}
          >
            {o.editSave}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <p className="text-ui text-ink-muted">{o.editHelp}</p>
        <SelectField
          label={o.editPlan}
          value={plan}
          onChange={(e) => setPlan(e.target.value)}
          options={plans.map((p) => ({ value: p.code, label: p.nameBn }))}
        />
        <p className="text-caption text-ink-muted">{o.editPriceNote}</p>
        <TextField
          label={o.editAmount}
          inputMode="numeric"
          value={amt}
          onChange={(e) => setAmt(e.target.value.replace(/[^0-9]/g, ''))}
          error={fieldError || undefined}
        />
        <NoteField label={o.editNote} value={note} onChange={(e) => setNote(e.target.value)} />
        <ErrorLine error={s.error} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
      </form>
    </Drawer>
  );
}

// ───────── OV-39 ─────────

export function ReopenDialog({
  t,
  open,
  offline,
  onClose,
  onSubmit,
  initialError,
  initialHeldId,
}: Common & {
  /** Gallery: show the conflict with a link to this payment. */
  initialHeldId?: string;
  onSubmit?: (v: object) => Promise<CommandResponse>;
}) {
  const o = t.adminPayments.overlays;
  const s = useSubmit(t, onSubmit, onClose, initialError);
  const held = s.heldId ?? initialHeldId ?? null;
  return (
    <Dialog open={open} onClose={onClose} title={o.reopenTitle} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void s.run({});
        }}
      >
        <p className="text-ui text-ink-muted">{o.reopenBody}</p>
        <ErrorLine error={s.error} />
        {held && (
          <p className="text-ui">
            <Link href={`/admin/payments/${held}`} className="text-brand underline">
              {o.reopenConflictLink}
            </Link>
          </p>
        )}
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <Footer
          t={t}
          confirm={o.reopenConfirm}
          working={s.working}
          disabled={offline || !onSubmit}
          onClose={onClose}
        />
      </form>
    </Dialog>
  );
}

// ───────── OV-40 ─────────

export function ReverseDialog({
  t,
  open,
  offline,
  onClose,
  onSubmit,
  initialError,
}: Common & { onSubmit?: (v: { reason: string }) => Promise<CommandResponse> }) {
  const o = t.adminPayments.overlays;
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const s = useSubmit(t, onSubmit, onClose, initialError);
  const missing = reason.trim().length === 0;
  return (
    <Dialog open={open} onClose={onClose} title={o.reverseTitle} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (missing) return;
          void s.run({ reason: reason.trim() });
        }}
      >
        <Banner tone="warning">{o.reverseBody}</Banner>
        <NoteField
          label={o.reverseReason}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={touched && missing ? t.adminPayments.errors.BAD_REQUEST : undefined}
        />
        <ErrorLine error={s.error} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <Footer
          t={t}
          confirm={o.reverseConfirm}
          tone="destructive"
          working={s.working}
          disabled={offline || !onSubmit}
          onClose={onClose}
        />
      </form>
    </Dialog>
  );
}

// ───────── OV-33 ─────────

export function EntitlementDialog({
  t,
  open,
  offline,
  onClose,
  mode,
  plans,
  onGrant,
  onRevoke,
  initialError,
}: Common & {
  mode: 'grant' | 'revoke';
  plans: readonly { code: string; nameBn: string }[];
  onGrant?: (v: {
    planCode: string;
    startsAt?: string;
    endsAt?: string;
    reason: string;
  }) => Promise<CommandResponse>;
  onRevoke?: (v: { reason: string }) => Promise<CommandResponse>;
}) {
  const o = t.adminPayments.overlays;
  const [plan, setPlan] = useState(plans[0]?.code ?? '');
  const [starts, setStarts] = useState('');
  const [ends, setEnds] = useState('');
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const grant = mode === 'grant';
  const s = useSubmit<Record<string, string>>(
    t,
    grant
      ? onGrant && (async (v) => onGrant(v as Parameters<NonNullable<typeof onGrant>>[0]))
      : onRevoke && (async (v) => onRevoke(v as { reason: string })),
    onClose,
    initialError,
  );
  const missing = reason.trim().length === 0;
  const half = (starts === '') !== (ends === '');
  return (
    <Dialog open={open} onClose={onClose} title={grant ? o.grantTitle : o.revokeTitle} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (missing || (grant && half)) return;
          void s.run(
            grant
              ? {
                  planCode: plan,
                  reason: reason.trim(),
                  ...(starts ? { startsAt: new Date(starts).toISOString() } : {}),
                  ...(ends ? { endsAt: new Date(ends).toISOString() } : {}),
                }
              : { reason: reason.trim() },
          );
        }}
      >
        {grant ? (
          <>
            <SelectField
              label={o.grantPlan}
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              options={plans.map((p) => ({ value: p.code, label: p.nameBn }))}
            />
            <TextField
              label={o.grantStarts}
              type="datetime-local"
              value={starts}
              onChange={(e) => setStarts(e.target.value)}
            />
            <TextField
              label={o.grantEnds}
              type="datetime-local"
              value={ends}
              onChange={(e) => setEnds(e.target.value)}
              helper={o.grantDatesHelp}
              error={touched && half ? t.adminPayments.errors.INVALID_WINDOW : undefined}
            />
          </>
        ) : (
          <Banner tone="warning">{o.revokeBody}</Banner>
        )}
        <NoteField
          label={grant ? o.grantReason : o.revokeReason}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={touched && missing ? t.adminPayments.errors.BAD_REQUEST : undefined}
        />
        <ErrorLine error={s.error} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <Footer
          t={t}
          confirm={grant ? o.grantConfirm : o.revokeConfirm}
          tone={grant ? 'primary' : 'destructive'}
          working={s.working}
          disabled={offline || !(grant ? onGrant : onRevoke)}
          onClose={onClose}
        />
      </form>
    </Dialog>
  );
}
