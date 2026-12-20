'use client';

import { useState } from 'react';
import type { Dict } from '@/i18n';
import type {
  ActionResult,
  ExamBodyFormValues,
  ExamBodyType,
  FieldKey,
} from '@/dto/admin/academic';
import { slugify } from '@/lib/academic/slug';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { errorText } from './node-drawer';
import { statusOptions } from './status-badge';

export const EMPTY_BODY_FORM: ExamBodyFormValues = {
  type: 'EDUCATION_BOARD',
  code: '',
  slug: '',
  nameBn: '',
  nameEn: '',
  status: 'ACTIVE',
};

export const BODY_TYPES: readonly ExamBodyType[] = [
  'EDUCATION_BOARD',
  'UNIVERSITY',
  'INSTITUTION',
  'PLATFORM',
];

/** OV-03 exam body create/edit drawer. Type, code and slug are read-only after creation. */
export function ExamBodyDrawer({
  t,
  mode,
  initial,
  offline,
  archiveBlocked,
  forcedSaving,
  initialErrors,
  initialFormError,
  onSave,
  onClose,
}: {
  t: Dict;
  mode: 'create' | 'edit';
  /** ALL_BOARDS: the status list leaves out Archived (the server refuses it too). */
  archiveBlocked?: boolean;
  initial: ExamBodyFormValues;
  offline?: boolean;
  forcedSaving?: boolean;
  initialErrors?: Partial<Record<FieldKey, string>>;
  initialFormError?: string;
  onSave: (v: ExamBodyFormValues) => Promise<ActionResult>;
  onClose: () => void;
}) {
  const d = t.academic.dialogs;
  const creating = mode === 'create';
  const [v, setV] = useState<ExamBodyFormValues>(initial);
  const [slugTouched, setSlugTouched] = useState(!creating);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>(initialErrors ?? {});
  const [formError, setFormError] = useState(initialFormError ?? '');
  const [saving, setSaving] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);

  const set = <K extends keyof ExamBodyFormValues>(k: K, val: ExamBodyFormValues[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    setErrors((p) => ({ ...p, [k]: undefined }));
  };

  function requestClose() {
    if (dirty && !confirmClose) setConfirmClose(true);
    else onClose();
  }

  async function submit() {
    const next: Partial<Record<FieldKey, string>> = {};
    if (!v.nameBn.trim()) next.nameBn = d.errRequired;
    if (!v.nameEn.trim()) next.nameEn = d.errRequired;
    if (creating && !v.code.trim()) next.code = d.errRequired;
    if (creating && !v.slug.trim()) next.slug = d.errRequired;
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setSaving(true);
    setFormError('');
    const r = await onSave(v);
    setSaving(false);
    if (!r.ok) {
      if (r.field) setErrors({ [r.field]: errorText(t, r.error) });
      else setFormError(errorText(t, r.error));
    }
  }

  return (
    <Drawer
      open
      onRequestClose={requestClose}
      title={creating ? t.examBodies.createTitle : t.examBodies.editTitle}
      closeLabel={t.common.close}
      footer={
        <>
          <Button variant="secondary" onClick={requestClose}>
            {t.common.cancel}
          </Button>
          <Button
            onClick={submit}
            disabled={offline}
            loading={saving || forcedSaving}
            loadingLabel={d.saving}
          >
            {d.save}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {formError && <Banner tone="error">{formError}</Banner>}
        {confirmClose && (
          <Banner
            tone="warning"
            action={
              <div className="flex flex-col gap-2">
                <Button variant="secondary" onClick={() => setConfirmClose(false)}>
                  {d.keepEditing}
                </Button>
                <Button variant="destructive" onClick={onClose}>
                  {d.discard}
                </Button>
              </div>
            }
          >
            {d.dirty}
          </Banner>
        )}
        <TextField
          label={t.academic.nameBn}
          value={v.nameBn}
          lang="bn"
          onChange={(e) => set('nameBn', e.target.value)}
          error={errors.nameBn}
          autoComplete="off"
        />
        <TextField
          label={t.academic.nameEn}
          value={v.nameEn}
          lang="en"
          onChange={(e) => {
            set('nameEn', e.target.value);
            if (creating && !slugTouched) setV((p) => ({ ...p, slug: slugify(e.target.value) }));
          }}
          error={errors.nameEn}
          autoComplete="off"
        />
        <SelectField
          label={t.examBodies.type}
          value={v.type}
          disabled={!creating}
          onChange={(e) => set('type', e.target.value as ExamBodyType)}
          options={BODY_TYPES.map((x) => ({ value: x, label: t.examBodies.types[x] }))}
        />
        <TextField
          label={d.code}
          value={v.code}
          disabled={!creating}
          helper={creating ? d.codeHelper : d.locked}
          onChange={(e) => set('code', e.target.value.toUpperCase())}
          error={errors.code}
          autoComplete="off"
          spellCheck={false}
        />
        <TextField
          label={d.slug}
          value={v.slug}
          disabled={!creating}
          helper={creating ? d.slugHelper : d.locked}
          onChange={(e) => {
            setSlugTouched(true);
            set('slug', e.target.value.toLowerCase());
          }}
          error={errors.slug}
          autoComplete="off"
          spellCheck={false}
        />
        <SelectField
          label={t.academic.status.label}
          value={v.status}
          onChange={(e) => set('status', e.target.value as ExamBodyFormValues['status'])}
          options={statusOptions(t).filter((o) => !(archiveBlocked && o.value === 'ARCHIVED'))}
        />
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Drawer>
  );
}
