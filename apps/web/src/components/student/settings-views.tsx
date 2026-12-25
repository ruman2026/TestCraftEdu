'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ChevronRightIcon } from '@/components/ui/icons';
import { TextField } from '@/components/ui/text-field';
import { setUiLang } from '@/lib/use-ui-lang';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import type { SaveState } from '@/app/(auth)/me/settings/actions';
import { useStudent } from './student-context';

// STU-15 Settings and OV-20 (PRD C.14, C.1). The page authorizes on the server and hands over this student's own
// values; saving and the deletion request are server actions that re-authorize and use the session's user id.

export interface SettingsValues {
  displayName: string;
  hscYear: number | null;
  dailyGoal: number;
  uiLanguage: 'BN' | 'EN';
}

type SaveAction = (prev: SaveState, fd: FormData) => Promise<SaveState>;

export interface SettingsPreview {
  state?: SaveState['status'];
  deleteOpen?: boolean;
  deleteFailed?: boolean;
  offline?: boolean;
}

export function SettingsView({
  values,
  saveAction,
  deleteAction,
  preview,
}: {
  values: SettingsValues;
  saveAction?: SaveAction;
  deleteAction?: () => Promise<{ status: 'error' } | void>;
  preview?: SettingsPreview;
}) {
  const { c } = useStudent();
  const s = c.student.personal.settings;
  const d = c.student.personal.deleteDialog;
  const online = useOnline();
  const offline = preview?.offline ?? !online;
  const [state, formAction, pending] = useActionState<SaveState, FormData>(
    saveAction ?? (async () => ({ status: 'idle' })),
    { status: preview?.state ?? 'idle' },
  );
  const [lang, setLang] = useState<'BN' | 'EN'>(values.uiLanguage);
  const [confirm, setConfirm] = useState(preview?.deleteOpen ?? false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(preview?.deleteFailed ?? false);

  // The device language follows what was saved (the interface reads this device's cookie, not the database).
  useEffect(() => {
    if (state.status === 'saved' && state.language) setUiLang(state.language);
  }, [state]);

  const confirmDelete = async () => {
    if (!deleteAction) return;
    setDeleting(true);
    setDeleteFailed(false);
    try {
      const out = await deleteAction(); // success redirects to /login and never returns
      if (out && out.status === 'error') setDeleteFailed(true);
    } catch (e) {
      // A redirect from the action surfaces as a thrown navigation signal in some clients: let it through.
      if (e instanceof Error && /NEXT_REDIRECT/.test(e.message)) throw e;
      setDeleteFailed(true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6" data-testid="settings">
      <h1 className="text-title text-ink">{s.title}</h1>
      {offline && <Banner tone="offline">{s.offline}</Banner>}
      {state.status === 'saved' && <Banner tone="success">{s.saved}</Banner>}
      {state.status === 'invalid' && <Banner tone="error">{s.invalid}</Banner>}
      {state.status === 'error' && <Banner tone="error">{s.failed}</Banner>}

      <form action={formAction} className="flex flex-col gap-4">
        <TextField
          label={s.displayName}
          name="displayName"
          defaultValue={values.displayName}
          autoComplete="name"
          maxLength={80}
          required
        />
        <TextField
          label={s.hscYear}
          name="hscYear"
          defaultValue={values.hscYear?.toString() ?? ''}
          inputMode="numeric"
          maxLength={4}
        />
        <TextField
          label={s.dailyGoal}
          helper={s.dailyGoalHint}
          name="dailyGoal"
          defaultValue={String(values.dailyGoal)}
          inputMode="numeric"
          maxLength={3}
          required
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="text-ui text-ink">{s.language}</legend>
          <div className="flex gap-2">
            {(['BN', 'EN'] as const).map((l) => (
              <label
                key={l}
                className="tap flex min-h-12 flex-1 cursor-pointer items-center gap-2 rounded-control border border-control px-4 has-[:checked]:border-brand has-[:checked]:bg-brand-tint"
              >
                <input
                  type="radio"
                  name="uiLanguage"
                  value={l}
                  checked={lang === l}
                  onChange={() => setLang(l)}
                  className="size-5 accent-[var(--color-brand)]"
                />
                <span className="text-ui">{l === 'BN' ? s.langBn : s.langEn}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" loading={pending} loadingLabel={c.common.working} disabled={offline}>
          {s.save}
        </Button>
      </form>

      <Link
        href={STUDENT_ROUTES.devices}
        className="tap flex min-h-16 items-center gap-4 border-y border-hairline py-3 hover:bg-tint"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-ui text-ink">{s.devices}</span>
          <span className="text-caption text-ink-muted">{s.devicesHint}</span>
        </span>
        <ChevronRightIcon size={20} className="shrink-0 text-ink-subtle" />
      </Link>

      <section aria-labelledby="danger" className="flex flex-col gap-2">
        <h2 id="danger" className="text-section text-ink">
          {s.dangerTitle}
        </h2>
        <p className="text-caption text-ink-muted">{s.deleteHint}</p>
        <button
          type="button"
          onClick={() => setConfirm(true)}
          disabled={offline}
          className={buttonClass('destructive')}
          data-testid="delete-account"
        >
          {s.deleteAccount}
        </button>
      </section>

      {confirm && (
        <Dialog open onClose={() => !deleting && setConfirm(false)} title={d.title} wide>
          <p className="text-ui text-ink-muted">{d.body}</p>
          {deleteFailed && <Banner tone="error">{d.failed}</Banner>}
          <div className="flex flex-col gap-3">
            <Button
              variant="destructive"
              fullWidth
              loading={deleting}
              loadingLabel={d.working}
              disabled={offline}
              onClick={() => void confirmDelete()}
              data-testid="confirm-delete"
            >
              {d.confirm}
            </Button>
            <Button variant="ghost" fullWidth onClick={() => setConfirm(false)} disabled={deleting}>
              {d.cancel}
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
