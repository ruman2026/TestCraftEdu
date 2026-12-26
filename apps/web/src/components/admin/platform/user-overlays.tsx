'use client';

import { useState } from 'react';
import { Banner } from '@/components/ui/banner';
import { Dialog } from '@/components/ui/dialog';
import { NoteField } from '@/components/admin/payments/shared';
import { STAFF_ASSIGNABLE_ROLES, type AccessInput, type SubjectOptionDTO } from '@/dto/admin/users';
import type { Dict } from '@/i18n';
import { ErrorLine, Footer, useCommand, type PlatformResult } from './shared';

// OV-31 (assign / remove staff roles and a Content Editor's subjects; Super Admin only) and OV-32 (suspend / restore;
// Admin and Super Admin). Each overlay owns its fields and error line, calls an optional `onSubmit` (the server action),
// and closes itself only on success. Server actions authorize again and re-read the actor's roles inside the transaction.

interface Common {
  t: Dict;
  open: boolean;
  offline: boolean;
  onClose: () => void;
  /** Gallery: show this error from the start. */
  initialError?: string;
}

type Assignable = (typeof STAFF_ASSIGNABLE_ROLES)[number];
const isAssignable = (r: string): r is Assignable =>
  (STAFF_ASSIGNABLE_ROLES as readonly string[]).includes(r);

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  a.size === b.size && [...a].every((x) => b.has(x));

// ───────── OV-31 ─────────

export function AccessDialog({
  t,
  open,
  offline,
  onClose,
  onSubmit,
  initialError,
  currentRoles,
  currentSubjectIds,
  subjectOptions,
  isSelf,
}: Common & {
  currentRoles: readonly string[];
  currentSubjectIds: readonly string[];
  subjectOptions: readonly SubjectOptionDTO[];
  /** The target is the signed-in Super Admin: their own Super Admin role stays checked and disabled. */
  isSelf: boolean;
  onSubmit?: (v: AccessInput) => Promise<PlatformResult>;
}) {
  const a = t.adminPlatform.access;
  const initialStaff = new Set(currentRoles.filter(isAssignable));
  const [roles, setRoles] = useState<ReadonlySet<string>>(initialStaff);
  const [subjects, setSubjects] = useState<ReadonlySet<string>>(new Set(currentSubjectIds));
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const s = useCommand<AccessInput>(t, onSubmit, onClose, initialError);

  const grant = STAFF_ASSIGNABLE_ROLES.filter((r) => roles.has(r) && !initialStaff.has(r));
  const revoke = STAFF_ASSIGNABLE_ROLES.filter((r) => !roles.has(r) && initialStaff.has(r));
  const editor = roles.has('CONTENT_EDITOR');
  const subjectsChanged = editor && !sameSet(subjects, new Set(currentSubjectIds));
  const nothing = grant.length === 0 && revoke.length === 0 && !subjectsChanged;

  const toggleRole = (r: string, on: boolean) =>
    setRoles((prev) => {
      const next = new Set(prev);
      if (on) next.add(r);
      else next.delete(r);
      return next;
    });
  const toggleSubject = (id: string, on: boolean) =>
    setSubjects((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <Dialog open={open} onClose={onClose} title={a.title} xwide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (nothing) return;
          void s.run({
            ...(grant.length ? { grant } : {}),
            ...(revoke.length ? { revoke } : {}),
            ...(subjectsChanged ? { subjectIds: [...subjects] } : {}),
            ...(reason.trim() ? { reason: reason.trim() } : {}),
          });
        }}
      >
        <p className="text-ui text-ink-muted">{a.body}</p>

        <fieldset className="flex flex-col gap-1">
          <legend className="text-ui text-ink">{a.rolesLegend}</legend>
          {STAFF_ASSIGNABLE_ROLES.map((r) => {
            const lockedSelf = isSelf && r === 'SUPER_ADMIN' && initialStaff.has(r);
            return (
              <label key={r} className="flex min-h-12 items-center gap-3 text-ui text-ink">
                <input
                  type="checkbox"
                  className="size-6 accent-[var(--color-brand)]"
                  checked={roles.has(r)}
                  disabled={lockedSelf}
                  onChange={(e) => toggleRole(r, e.target.checked)}
                />
                {t.admin.roles[r]}
              </label>
            );
          })}
          <p className="text-caption text-ink-muted">{a.studentNote}</p>
          {isSelf && initialStaff.has('SUPER_ADMIN') && (
            <p className="text-caption text-ink-muted">{a.selfSuperAdmin}</p>
          )}
        </fieldset>

        {editor && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-ui text-ink">{a.subjectsLegend}</legend>
            <p className="text-caption text-ink-muted">{a.subjectsHelp}</p>
            <div className="flex max-h-56 flex-col overflow-y-auto rounded-control border border-hairline px-3">
              {subjectOptions.map((o) => (
                <label key={o.id} className="flex min-h-12 items-center gap-3 text-ui text-ink">
                  <input
                    type="checkbox"
                    className="size-6 shrink-0 accent-[var(--color-brand)]"
                    checked={subjects.has(o.id)}
                    onChange={(e) => toggleSubject(o.id, e.target.checked)}
                  />
                  {o.nameBn}
                </label>
              ))}
            </div>
            {subjects.size === 0 && <Banner tone="warning">{a.subjectsAllWarn}</Banner>}
          </fieldset>
        )}

        {revoke.length > 0 && <Banner tone="warning">{a.removeWarn}</Banner>}
        <NoteField
          label={a.reasonLabel}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {touched && nothing && <Banner tone="info">{a.noChange}</Banner>}
        <ErrorLine error={s.error} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <Footer
          t={t}
          confirm={a.confirm}
          working={s.working}
          disabled={offline || !onSubmit}
          onClose={onClose}
        />
      </form>
    </Dialog>
  );
}

// ───────── OV-32 ─────────

export function SuspendDialog({
  t,
  open,
  offline,
  onClose,
  onSubmit,
  initialError,
  mode,
}: Common & {
  mode: 'suspend' | 'restore';
  onSubmit?: (v: { reason: string }) => Promise<PlatformResult>;
}) {
  const o = t.adminPlatform.suspend;
  const suspend = mode === 'suspend';
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const s = useCommand<{ reason: string }>(t, onSubmit, onClose, initialError);
  const missing = reason.trim().length === 0;
  return (
    <Dialog open={open} onClose={onClose} title={suspend ? o.suspendTitle : o.restoreTitle} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (missing) return;
          void s.run({ reason: reason.trim() });
        }}
      >
        <Banner tone={suspend ? 'warning' : 'info'}>
          {suspend ? o.suspendBody : o.restoreBody}
        </Banner>
        <NoteField
          label={o.reasonLabel}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={touched && missing ? t.adminPlatform.common.errors.BAD_REQUEST : undefined}
        />
        <ErrorLine error={s.error} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <Footer
          t={t}
          confirm={suspend ? o.suspendConfirm : o.restoreConfirm}
          tone={suspend ? 'destructive' : 'primary'}
          working={s.working}
          disabled={offline || !onSubmit}
          onClose={onClose}
        />
      </form>
    </Dialog>
  );
}
