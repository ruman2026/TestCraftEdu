'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { whenText } from '@/components/exam/format';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { PaymentDetailDTO } from '@/dto/admin/payments';
import { fmt, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { StatusChip } from './list-view';
import {
  ApproveDialog,
  EditPaymentDrawer,
  EntitlementDialog,
  RejectDialog,
  ReopenDialog,
  ReverseDialog,
} from './overlays';
import { taka, type CommandResponse } from './shared';

// ADM-16 Payment detail (PRD I.4, I.10): the full sender number lives here only. Decisions open OV-36..OV-40; the user's
// membership opens OV-33 (grant / revoke). Callbacks are optional so the gallery renders without a server.

export type PaymentDetailStatus = 'success' | 'loading' | 'error' | 'offline';
export type DetailOverlay =
  'approve' | 'reject' | 'edit' | 'reopen' | 'reverse' | 'grant' | 'revoke' | null;

export interface PaymentDetailActions {
  approve?: (v: { overrideReason?: string }) => Promise<CommandResponse>;
  reject?: (v: { reason: string; note?: string }) => Promise<CommandResponse>;
  edit?: (v: {
    planCode?: string;
    amountBdtClaimed?: number;
    note?: string;
  }) => Promise<CommandResponse>;
  reopen?: (v: object) => Promise<CommandResponse>;
  reverse?: (v: { reason: string }) => Promise<CommandResponse>;
  grant?: (v: {
    planCode: string;
    startsAt?: string;
    endsAt?: string;
    reason: string;
  }) => Promise<CommandResponse>;
  revoke?: (v: { reason: string }) => Promise<CommandResponse>;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 desktop:flex-row desktop:gap-4">
      <dt className="text-caption text-ink-muted desktop:w-48 desktop:shrink-0">{label}</dt>
      <dd className="num min-w-0 break-words text-ui text-ink">{children}</dd>
    </div>
  );
}

export function PaymentDetailView({
  t,
  user,
  nav,
  status,
  data,
  actions,
  signOutAction,
  referenceId,
  previewOverlay = null,
  previewError,
  previewHeldId,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: PaymentDetailStatus;
  data: PaymentDetailDTO;
  actions?: PaymentDetailActions;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
  /** Gallery: open this overlay first. */
  previewOverlay?: DetailOverlay;
  previewError?: string;
  previewHeldId?: string;
}) {
  const d = t.adminPayments.detail;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const [overlay, setOverlay] = useState<DetailOverlay>(previewOverlay);
  const close = () => setOverlay(null);
  // After a decision the queue is the next stop (ADM-16 exit); other changes refresh in place.
  const leave = (to: string | null) => () => (to ? router.push(to) : router.refresh());
  const wrap = <V,>(fn: ((v: V) => Promise<CommandResponse>) | undefined, to: string | null) =>
    fn &&
    (async (v: V): Promise<CommandResponse> => {
      const r = await fn(v);
      if (r.ok) leave(to)();
      return r;
    });

  const underpaid = data.claimedBdt < data.expectedBdt;
  const grantable = data.editablePlans.map((p) => ({ code: p.code, nameBn: p.nameBn }));

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/payments"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[860px] flex-col gap-5">
        <Link href="/admin/payments" className="text-ui text-brand underline">
          {d.back}
        </Link>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={d.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-48" />
              <Skeleton className="h-32" />
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={d.failed}
            referenceLabel={d.reference2}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={() => router.refresh()}>
                {t.common.retry}
              </Button>
            }
          />
        )}

        {(status === 'success' || status === 'offline') && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-title text-ink desktop:text-display">
                {fmt(d.title, { plan: data.plan.nameBn, user: data.user.displayName })}
              </h1>
              <StatusChip t={t} status={data.status} />
            </div>

            <div className="flex flex-wrap gap-3" data-testid="decision-actions">
              {data.status === 'PENDING' && (
                <>
                  <Button onClick={() => setOverlay('approve')} disabled={offline}>
                    {d.approve}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setOverlay('reject')}
                    disabled={offline}
                  >
                    {d.reject}
                  </Button>
                  <Button variant="secondary" onClick={() => setOverlay('edit')} disabled={offline}>
                    {d.edit}
                  </Button>
                </>
              )}
              {data.status === 'REJECTED' && (
                <Button onClick={() => setOverlay('reopen')} disabled={offline}>
                  {d.reopen}
                </Button>
              )}
              {data.status === 'APPROVED' && (
                <Button
                  variant="destructive"
                  onClick={() => setOverlay('reverse')}
                  disabled={offline}
                >
                  {d.reverse}
                </Button>
              )}
            </div>

            {underpaid && data.status === 'PENDING' && (
              <Banner tone="warning">{t.adminPayments.overlays.approveUnder}</Banner>
            )}
            {data.earlierRejections.length > 0 && (
              <Banner tone="warning">
                {d.earlier}
                {': '}
                {data.earlierRejections
                  .map((r) => (r.reason ? t.adminPayments.reason[r.reason] : '—'))
                  .join(', ')}
              </Banner>
            )}

            <section aria-labelledby="facts" className="flex flex-col">
              <h2 id="facts" className="text-section text-ink">
                {d.facts}
              </h2>
              <dl className="divide-y divide-hairline">
                <Fact label={d.plan}>{data.plan.nameBn}</Fact>
                <Fact label={d.expected}>{taka(t, data.expectedBdt)}</Fact>
                <Fact label={d.claimed}>{taka(t, data.claimedBdt)}</Fact>
                <Fact label={d.sender}>{data.senderMsisdn}</Fact>
                <Fact label={d.trxId}>{data.trxId}</Fact>
                <Fact label={d.reference}>{data.referenceCode}</Fact>
                <Fact label={d.submitted}>{whenText(data.submittedAt, 'bn')}</Fact>
                <Fact label={d.receiving}>
                  {data.receivingAccount.msisdn} · {data.receivingAccount.label}
                </Fact>
                <Fact label={d.user}>
                  {data.user.displayName} · {data.user.email}
                  {!data.user.emailVerified && (
                    <span className="ms-2 text-caption text-warning-text">{d.emailUnverified}</span>
                  )}
                </Fact>
                {data.reviewedByName && (
                  <Fact label={d.reviewedBy}>
                    {data.reviewedByName}
                    {data.reviewedAt ? ` · ${whenText(data.reviewedAt, 'bn')}` : ''}
                  </Fact>
                )}
                {data.rejectionReason && (
                  <Fact label={d.rejection}>
                    {t.adminPayments.reason[data.rejectionReason]}
                    {data.rejectionNote ? ` — ${data.rejectionNote}` : ''}
                  </Fact>
                )}
                {data.approvalOverrideNote && (
                  <Fact label={d.override}>{data.approvalOverrideNote}</Fact>
                )}
              </dl>
            </section>

            <section aria-labelledby="ent" className="flex flex-col gap-3">
              <h2 id="ent" className="text-section text-ink">
                {d.entitlement}
              </h2>
              {data.entitlement ? (
                <p className="num text-ui text-ink">
                  {data.entitlement.status === 'ACTIVE'
                    ? d.entitlementActive
                    : d.entitlementRevoked}
                  {' · '}
                  {fmt(d.entitlementWindow, {
                    from: whenText(data.entitlement.startsAt, 'bn'),
                    to: whenText(data.entitlement.endsAt, 'bn'),
                  })}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => setOverlay('grant')} disabled={offline}>
                  {d.grant}
                </Button>
                {data.entitlement?.status === 'ACTIVE' && (
                  <Button
                    variant="secondary"
                    onClick={() => setOverlay('revoke')}
                    disabled={offline}
                  >
                    {d.revoke}
                  </Button>
                )}
              </div>
            </section>

            <section aria-labelledby="past" className="flex flex-col gap-2">
              <h2 id="past" className="text-section text-ink">
                {d.past}
              </h2>
              {data.pastPayments.length === 0 ? (
                <p className="text-ui text-ink-muted">{d.noPast}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
                  {data.pastPayments.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={`/admin/payments/${p.id}`}
                        className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 py-2 hover:bg-tint"
                      >
                        <span className="text-ui text-ink">{p.planNameBn}</span>
                        <StatusChip t={t} status={p.status} />
                        <span className="num text-caption text-ink-muted">
                          {taka(t, p.claimedBdt)} · {whenText(p.submittedAt, 'bn')}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="timeline" className="flex flex-col gap-2">
              <h2 id="timeline" className="text-section text-ink">
                {d.timeline}
              </h2>
              <ol
                className="flex flex-col gap-3 border-s-2 border-hairline ps-4"
                data-testid="audit-timeline"
              >
                {data.audit.map((a) => (
                  <li key={a.id} className="flex flex-col gap-0.5">
                    <span className="text-ui text-ink">
                      {(t.adminPayments.detail.audit as Record<string, string>)[a.action] ??
                        a.action}
                      {' · '}
                      <span className="text-ink-muted">{a.actorName ?? d.system}</span>
                    </span>
                    <span className="num text-caption text-ink-muted">
                      {whenText(a.createdAt, 'bn')}
                    </span>
                    {a.changes.map((c) => (
                      <span key={c.field} className="num text-caption text-ink-muted">
                        {c.field}: {c.from ?? '—'} → {c.to ?? '—'}
                      </span>
                    ))}
                    {a.note && <span className="text-caption text-ink">{a.note}</span>}
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </div>

      <ApproveDialog
        t={t}
        open={overlay === 'approve'}
        offline={offline}
        onClose={close}
        underpaid={underpaid}
        onSubmit={wrap(actions?.approve, '/admin/payments?status=PENDING')}
        {...(previewError && overlay === 'approve' ? { initialError: previewError } : {})}
      />
      <RejectDialog
        t={t}
        open={overlay === 'reject'}
        offline={offline}
        onClose={close}
        onSubmit={wrap(actions?.reject, '/admin/payments?status=PENDING')}
        {...(previewError && overlay === 'reject' ? { initialError: previewError } : {})}
      />
      {overlay === 'edit' && (
        <EditPaymentDrawer
          t={t}
          open
          offline={offline}
          onClose={close}
          planCode={data.plan.code}
          amount={data.claimedBdt}
          plans={data.editablePlans}
          onSubmit={wrap(actions?.edit, null)}
          {...(previewError ? { initialError: previewError } : {})}
        />
      )}
      <ReopenDialog
        t={t}
        open={overlay === 'reopen'}
        offline={offline}
        onClose={close}
        onSubmit={wrap(actions?.reopen, null)}
        {...(previewError && overlay === 'reopen' ? { initialError: previewError } : {})}
        {...(previewHeldId && overlay === 'reopen' ? { initialHeldId: previewHeldId } : {})}
      />
      <ReverseDialog
        t={t}
        open={overlay === 'reverse'}
        offline={offline}
        onClose={close}
        onSubmit={wrap(actions?.reverse, null)}
        {...(previewError && overlay === 'reverse' ? { initialError: previewError } : {})}
      />
      <EntitlementDialog
        t={t}
        open={overlay === 'grant' || overlay === 'revoke'}
        mode={overlay === 'revoke' ? 'revoke' : 'grant'}
        offline={offline}
        onClose={close}
        plans={grantable}
        onGrant={wrap(actions?.grant, null)}
        onRevoke={wrap(actions?.revoke, null)}
        {...(previewError && (overlay === 'grant' || overlay === 'revoke')
          ? { initialError: previewError }
          : {})}
      />
    </AdminShell>
  );
}
