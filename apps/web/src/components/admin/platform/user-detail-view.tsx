'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { whenText } from '@/components/exam/format';
import { EntitlementDialog } from '@/components/admin/payments/overlays';
import type { CommandResponse } from '@/components/admin/payments/shared';
import { taka } from '@/components/admin/payments/shared';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { AccessInput, UserDetailDTO } from '@/dto/admin/users';
import { fmt, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { AccessDialog, SuspendDialog } from './user-overlays';
import { Chip, dateText, type PlatformResult } from './shared';

// ADM-21 User detail (PRD C.1, J.13, L.9): profile with the FULL email (Admin / Super Admin only), roles, a Content
// Editor's subjects, entitlements, payments, active sessions and a short audit excerpt. Buttons open OV-31 (roles,
// Super Admin only), OV-32 (suspend / restore) and OV-33 (grant / revoke membership). What each viewer sees follows the
// `viewer` flags; the server actions authorize again.

export type UserDetailStatus = 'success' | 'loading' | 'error' | 'offline';
export type UserOverlay = 'access' | 'suspend' | 'restore' | 'grant' | 'revoke';

export interface UserDetailActions {
  suspend?: (v: { reason: string }) => Promise<PlatformResult>;
  restore?: (v: { reason: string }) => Promise<PlatformResult>;
  access?: (v: AccessInput) => Promise<PlatformResult>;
  grant?: (v: {
    planCode: string;
    startsAt?: string;
    endsAt?: string;
    reason: string;
  }) => Promise<CommandResponse>;
  revoke?: (entitlementId: string, v: { reason: string }) => Promise<CommandResponse>;
}

function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-card border border-hairline p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-section text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 tablet:flex-row tablet:gap-4">
      <dt className="text-caption text-ink-muted tablet:w-40 tablet:shrink-0">{label}</dt>
      <dd className="min-w-0 break-words text-ui text-ink">{children}</dd>
    </div>
  );
}

export function UserDetailView({
  t,
  user,
  nav,
  status,
  data,
  actions,
  initialOverlay,
  overlayError,
  signOutAction,
  referenceId,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: UserDetailStatus;
  data: UserDetailDTO;
  actions?: UserDetailActions;
  /** Gallery: open this overlay from the start (and show `overlayError` in it). */
  initialOverlay?: UserOverlay;
  overlayError?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
}) {
  const d = t.adminPlatform.detail;
  const c = t.adminPlatform.common;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const [overlay, setOverlay] = useState<UserOverlay | null>(initialOverlay ?? null);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const close = () => setOverlay(null);
  const p = data.profile;
  const v = data.viewer;
  const isSuperAdmin = data.roles.some((r) => r.role === 'SUPER_ADMIN');
  const suspended = p.status === 'SUSPENDED';
  const suspendSubmit = overlay === 'suspend' ? actions?.suspend : actions?.restore;
  const revokeAction = actions?.revoke;
  const revokeSubmit =
    revokeAction && revokeId ? (x: { reason: string }) => revokeAction(revokeId, x) : undefined;

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/users"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[980px] flex-col gap-4">
        <Link href="/admin/users" className="text-ui text-brand">
          ← {d.back}
        </Link>

        {status === 'loading' && (
          <DelayedSkeleton label={d.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-10 w-2/3" />
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={d.failed}
            referenceLabel={c.reference}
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
            {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-title text-ink desktop:text-display">{p.displayName}</h1>
              {p.status !== 'ACTIVE' && (
                <Chip tone={suspended ? 'danger' : 'warning'}>
                  {t.adminPlatform.users.status[p.status]}
                </Chip>
              )}
            </div>
            {suspended && <Banner tone="error">{d.suspendedBanner}</Banner>}
            {p.status === 'DELETED' && <Banner tone="warning">{d.deletedBanner}</Banner>}
            {v.isSelf && <Banner tone="info">{d.selfNote}</Banner>}

            {(v.canAssignRoles || v.canSuspend) && (
              <div className="flex flex-col gap-3 tablet:flex-row tablet:flex-wrap">
                {v.canAssignRoles && (
                  <Button variant="secondary" onClick={() => setOverlay('access')}>
                    {d.editRoles}
                  </Button>
                )}
                {v.canSuspend && p.status !== 'DELETED' && (
                  <Button
                    variant={suspended ? 'secondary' : 'destructive'}
                    disabled={!suspended && isSuperAdmin}
                    onClick={() => setOverlay(suspended ? 'restore' : 'suspend')}
                  >
                    {suspended ? d.restore : d.suspend}
                  </Button>
                )}
              </div>
            )}
            {v.canSuspend && !suspended && isSuperAdmin && (
              <p className="text-caption text-ink-muted">
                {t.adminPlatform.suspend.superAdminNote}
              </p>
            )}

            <Section title={d.sections.profile}>
              <dl className="flex flex-col gap-2">
                <Fact label={d.email}>
                  <span dir="ltr" className="num">
                    {p.email}
                  </span>{' '}
                  <Chip tone={p.emailVerified ? 'success' : 'warning'}>
                    {p.emailVerified ? d.verified : d.unverified}
                  </Chip>
                  <span className="mt-1 block text-caption text-ink-muted">
                    {t.adminPlatform.detail.emailNote}
                  </span>
                </Fact>
                <Fact label={d.reference}>
                  <span className="num">{p.referenceCode}</span>
                </Fact>
                {p.hscYear !== null && (
                  <Fact label={d.hscYear}>
                    <span className="num">{p.hscYear}</span>
                  </Fact>
                )}
                <Fact label={d.language}>{d.languages[p.uiLanguage]}</Fact>
                <Fact label={d.joined}>{dateText(p.createdAt)}</Fact>
                {p.deleteRequestedAt && (
                  <Fact label={d.deleteRequested}>{dateText(p.deleteRequestedAt)}</Fact>
                )}
              </dl>
            </Section>

            <Section title={d.sections.roles}>
              <ul className="flex flex-col divide-y divide-hairline">
                {data.roles.map((r) => (
                  <li key={r.role} className="flex flex-col gap-0.5 py-2">
                    <span className="text-ui text-ink">{t.admin.roles[r.role]}</span>
                    <span className="text-caption text-ink-muted">
                      {r.grantedByName
                        ? fmt(d.grantedBy, { name: r.grantedByName, date: dateText(r.grantedAt) })
                        : fmt(d.grantedBySystem, { date: dateText(r.grantedAt) })}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title={d.sections.subjects}>
              {data.roles.some((r) => r.role === 'CONTENT_EDITOR') ? (
                data.editorSubjects.length === 0 ? (
                  <p className="text-ui text-ink-muted">{d.subjectsAll}</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {data.editorSubjects.map((s) => (
                      <li key={s.id}>
                        <Chip tone="brand">{s.nameBn}</Chip>
                      </li>
                    ))}
                  </ul>
                )
              ) : (
                <p className="text-ui text-ink-muted">{d.subjectsNotEditor}</p>
              )}
            </Section>

            <Section
              title={d.sections.entitlements}
              action={
                v.canManageEntitlements && data.grantablePlans.length > 0 ? (
                  <Button variant="secondary" onClick={() => setOverlay('grant')}>
                    {d.grant}
                  </Button>
                ) : undefined
              }
            >
              {data.entitlements.length === 0 ? (
                <p className="text-ui text-ink-muted">{d.noEntitlements}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-hairline">
                  {data.entitlements.map((e) => (
                    <li key={e.id} className="flex flex-col gap-1 py-2">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-ui text-ink">{e.planNameBn}</span>
                        <Chip
                          tone={
                            e.status === 'REVOKED' ? 'danger' : e.inEffect ? 'success' : 'neutral'
                          }
                        >
                          {e.status === 'REVOKED'
                            ? d.entStatus.revoked
                            : e.inEffect
                              ? d.entStatus.inEffect
                              : d.entStatus.ended}
                        </Chip>
                      </span>
                      <span className="text-caption text-ink-muted">
                        {fmt(d.window, { from: dateText(e.startsAt), to: dateText(e.endsAt) })}
                      </span>
                      {v.canManageEntitlements && e.status === 'ACTIVE' && (
                        <div>
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setRevokeId(e.id);
                              setOverlay('revoke');
                            }}
                          >
                            {d.revoke}
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={d.sections.payments}>
              {data.payments.length === 0 ? (
                <p className="text-ui text-ink-muted">{d.noPayments}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-hairline">
                  {data.payments.map((pay) => (
                    <li key={pay.id}>
                      <Link
                        href={`/admin/payments/${pay.id}`}
                        className="flex min-h-12 flex-col justify-center gap-0.5 py-2 hover:bg-tint"
                      >
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-ui text-ink">{pay.planNameBn}</span>
                          <Chip
                            tone={
                              pay.status === 'APPROVED'
                                ? 'success'
                                : pay.status === 'PENDING'
                                  ? 'warning'
                                  : 'danger'
                            }
                          >
                            {t.adminPayments.status[pay.status]}
                          </Chip>
                        </span>
                        <span className="num text-caption text-ink-muted">
                          {taka(t, pay.amountBdt)} · {dateText(pay.submittedAt)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={d.sections.sessions}>
              {data.sessions.length === 0 ? (
                <p className="text-ui text-ink-muted">{d.noSessions}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-hairline">
                  {data.sessions.map((s) => (
                    <li key={s.id} className="flex flex-col gap-0.5 py-2">
                      <span className="text-ui text-ink">{s.device}</span>
                      <span className="text-caption text-ink-muted">
                        {fmt(d.sessionLine, {
                          created: whenText(s.createdAt, 'bn'),
                          expires: dateText(s.expiresAt),
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section
              title={d.sections.audit}
              action={
                <Link href={`/admin/audit?entity=${p.id}`} className={buttonClass('ghost')}>
                  {d.viewAudit}
                </Link>
              }
            >
              {data.audit.length === 0 ? (
                <p className="text-ui text-ink-muted">{d.noAudit}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-hairline">
                  {data.audit.map((a) => (
                    <li key={a.id} className="flex flex-col gap-0.5 py-2">
                      <span className="num text-ui text-ink" dir="ltr">
                        {a.action}
                      </span>
                      <span className="text-caption text-ink-muted">
                        {fmt(d.auditLine, {
                          who: a.actorName ?? d.systemActor,
                          date: whenText(a.createdAt, 'bn'),
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </>
        )}
      </div>

      {overlay === 'access' && (
        <AccessDialog
          t={t}
          open
          offline={offline}
          onClose={close}
          {...(overlayError ? { initialError: overlayError } : {})}
          {...(actions?.access ? { onSubmit: actions.access } : {})}
          currentRoles={data.roles.map((r) => r.role)}
          currentSubjectIds={data.editorSubjects.map((s) => s.id)}
          subjectOptions={data.subjectOptions}
          isSelf={v.isSelf}
        />
      )}
      {(overlay === 'suspend' || overlay === 'restore') && (
        <SuspendDialog
          t={t}
          open
          offline={offline}
          onClose={close}
          mode={overlay}
          {...(overlayError ? { initialError: overlayError } : {})}
          {...(suspendSubmit ? { onSubmit: suspendSubmit } : {})}
        />
      )}
      {(overlay === 'grant' || overlay === 'revoke') && (
        <EntitlementDialog
          t={t}
          open
          offline={offline}
          onClose={close}
          mode={overlay}
          plans={data.grantablePlans}
          {...(overlayError ? { initialError: overlayError } : {})}
          {...(actions?.grant ? { onGrant: actions.grant } : {})}
          {...(revokeSubmit ? { onRevoke: revokeSubmit } : {})}
        />
      )}
    </AdminShell>
  );
}
