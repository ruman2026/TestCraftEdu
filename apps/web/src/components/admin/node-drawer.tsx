'use client';

import { useState } from 'react';
import { fmt, type Dict } from '@/i18n';
import type {
  ActionError,
  ActionResult,
  FieldKey,
  GroupOptionDTO,
  NodeFormValues,
  NodeKind,
} from '@/dto/admin/academic';
import { slugify } from '@/lib/academic/slug';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { statusOptions } from './status-badge';

export function errorText(t: Dict, e: ActionError): string {
  const d = t.academic.dialogs;
  return {
    required: d.errRequired,
    invalid: d.errInvalid,
    slug_taken: d.errSlugTaken,
    code_taken: d.errCodeTaken,
    number_taken: d.errNumberTaken,
    single_paper_conflict: d.errSingle,
    current_curriculum_exists: d.errCurrent,
    all_boards_protected: d.errAllBoards,
    generic: d.errGeneric,
  }[e];
}

export const EMPTY_NODE_FORM: NodeFormValues = {
  nameBn: '',
  nameEn: '',
  code: '',
  slug: '',
  number: '',
  status: 'ACTIVE',
  effectiveFromYear: '',
  effectiveToYear: '',
  freePreviewPercent: '',
  groups: [],
};

const HAS_CODE: readonly NodeKind[] = ['level', 'curriculum', 'subject'];
const HAS_SLUG: readonly NodeKind[] = ['level', 'subject', 'paper', 'chapter', 'topic'];
const HAS_NUMBER: readonly NodeKind[] = ['paper', 'chapter'];

/**
 * OV-01 node create/edit drawer. Code, number and slug are asked for once, at creation, and are
 * read-only afterwards (founder decision Q4). The slug follows the English name until typed over.
 */
export function NodeDrawer({
  t,
  mode,
  kind,
  initial,
  groupOptions,
  offline,
  forcedSaving,
  initialErrors,
  initialFormError,
  initialConfirmClose,
  onSave,
  onClose,
}: {
  t: Dict;
  mode: 'create' | 'edit';
  kind: NodeKind;
  initial: NodeFormValues;
  groupOptions: readonly GroupOptionDTO[];
  offline?: boolean;
  /** Gallery only: show the saving state without a request. */
  forcedSaving?: boolean;
  initialErrors?: Partial<Record<FieldKey, string>>;
  initialFormError?: string;
  initialConfirmClose?: boolean;
  onSave: (v: NodeFormValues) => Promise<ActionResult>;
  onClose: () => void;
}) {
  const d = t.academic.dialogs;
  const [v, setV] = useState<NodeFormValues>(initial);
  const [slugTouched, setSlugTouched] = useState(mode === 'edit');
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>(initialErrors ?? {});
  const [formError, setFormError] = useState(initialFormError ?? '');
  const [saving, setSaving] = useState(false);
  const [confirmClose, setConfirmClose] = useState(initialConfirmClose ?? false);
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const creating = mode === 'create';
  const kindLabel = t.academic.kinds[kind];

  const set = <K extends keyof NodeFormValues>(k: K, val: NodeFormValues[K]) => {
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
    if (creating && HAS_CODE.includes(kind) && !v.code.trim()) next.code = d.errRequired;
    if (creating && HAS_SLUG.includes(kind) && !v.slug.trim()) next.slug = d.errRequired;
    if (creating && HAS_NUMBER.includes(kind) && v.number.trim() === '')
      next.number = d.errRequired;
    if (kind === 'curriculum' && !v.effectiveFromYear.trim())
      next.effectiveFromYear = d.errRequired;
    if (kind === 'chapter' && v.freePreviewPercent !== '' && Number(v.freePreviewPercent) > 100)
      next.freePreviewPercent = d.errInvalid;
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

  const busy = saving || forcedSaving;
  const lockedHelper = d.locked;

  return (
    <Drawer
      open
      onRequestClose={requestClose}
      title={fmt(creating ? d.createTitle : d.editTitle, { kind: kindLabel })}
      closeLabel={t.common.close}
      footer={
        <>
          <Button variant="secondary" onClick={requestClose}>
            {t.common.cancel}
          </Button>
          <Button onClick={submit} disabled={offline} loading={busy} loadingLabel={d.saving}>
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
            if (creating && !slugTouched && HAS_SLUG.includes(kind))
              setV((p) => ({ ...p, slug: slugify(e.target.value) }));
          }}
          error={errors.nameEn}
          autoComplete="off"
        />

        {HAS_CODE.includes(kind) && (
          <TextField
            label={t.academic.dialogs.code}
            value={v.code}
            disabled={!creating}
            helper={creating ? d.codeHelper : lockedHelper}
            onChange={(e) => set('code', e.target.value.toUpperCase())}
            error={errors.code}
            autoComplete="off"
            spellCheck={false}
          />
        )}
        {HAS_NUMBER.includes(kind) && (
          <TextField
            label={kind === 'paper' ? d.paperNo : d.chapterNo}
            value={v.number}
            disabled={!creating}
            inputMode="numeric"
            helper={creating ? undefined : lockedHelper}
            onChange={(e) => set('number', e.target.value.replace(/[^0-9]/g, ''))}
            error={errors.number}
            autoComplete="off"
          />
        )}
        {kind === 'chapter' && (
          <TextField
            label={d.freePreview}
            value={v.freePreviewPercent}
            inputMode="numeric"
            maxLength={3}
            helper={d.freePreviewHelper}
            onChange={(e) => set('freePreviewPercent', e.target.value.replace(/[^0-9]/g, ''))}
            error={errors.freePreviewPercent}
            autoComplete="off"
          />
        )}
        {HAS_SLUG.includes(kind) && (
          <TextField
            label={d.slug}
            value={v.slug}
            disabled={!creating}
            helper={creating ? d.slugHelper : lockedHelper}
            onChange={(e) => {
              setSlugTouched(true);
              set('slug', e.target.value.toLowerCase());
            }}
            error={errors.slug}
            autoComplete="off"
            spellCheck={false}
          />
        )}
        {kind === 'curriculum' && (
          <>
            <TextField
              label={d.from}
              value={v.effectiveFromYear}
              inputMode="numeric"
              onChange={(e) => set('effectiveFromYear', e.target.value.replace(/[^0-9]/g, ''))}
              error={errors.effectiveFromYear}
              autoComplete="off"
            />
            <TextField
              label={d.to}
              value={v.effectiveToYear}
              inputMode="numeric"
              onChange={(e) => set('effectiveToYear', e.target.value.replace(/[^0-9]/g, ''))}
              error={errors.effectiveToYear}
              autoComplete="off"
            />
          </>
        )}
        {kind === 'subject' && groupOptions.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-ui text-ink">{t.academic.groups}</legend>
            {groupOptions.map((g) => {
              const link = v.groups.find((x) => x.groupId === g.id);
              return (
                <div key={g.id} className="flex flex-col gap-1 rounded-control bg-tint px-3 py-2">
                  <label className="flex min-h-11 items-center gap-3 text-ui text-ink">
                    <input
                      type="checkbox"
                      className="size-5 accent-brand"
                      checked={!!link}
                      onChange={(e) =>
                        set(
                          'groups',
                          e.target.checked
                            ? [...v.groups, { groupId: g.id, isCompulsory: false }]
                            : v.groups.filter((x) => x.groupId !== g.id),
                        )
                      }
                    />
                    {g.nameBn} <span className="text-ink-muted">· {g.nameEn}</span>
                  </label>
                  {link && (
                    <label className="flex min-h-11 items-center gap-3 ps-8 text-ui text-ink">
                      <input
                        type="checkbox"
                        className="size-5 accent-brand"
                        checked={link.isCompulsory}
                        onChange={(e) =>
                          set(
                            'groups',
                            v.groups.map((x) =>
                              x.groupId === g.id ? { ...x, isCompulsory: e.target.checked } : x,
                            ),
                          )
                        }
                      />
                      {t.academic.compulsory}
                    </label>
                  )}
                </div>
              );
            })}
          </fieldset>
        )}
        <SelectField
          label={t.academic.status.label}
          value={v.status}
          onChange={(e) => set('status', e.target.value as NodeFormValues['status'])}
          options={statusOptions(t)}
        />
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Drawer>
  );
}
