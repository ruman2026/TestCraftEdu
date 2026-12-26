'use client';

import { useEffect, useState } from 'react';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { RichTextarea } from './rich-textarea';
import type { ChangeKind } from './types';

const KINDS: ChangeKind[] = ['TYPO', 'EXPLANATION', 'FORMATTING', 'OTHER'];

export interface SaveChoice {
  kind: ChangeKind;
  note: string;
  closeReports: boolean;
}

/**
 * OV-21 "save as new version" (PRD J.3): a change kind and a required note. A published question goes live the moment it
 * is saved, so the sheet says so; opened from the reports queue it also offers to close the open reports as Fixed.
 */
export function SaveDialog({
  t,
  open,
  live,
  openReports,
  busy,
  error,
  title,
  onClose,
  onConfirm,
}: {
  t: Dict;
  open: boolean;
  /** The question is PUBLISHED, so this version replaces what students see. */
  live: boolean;
  /** Open reports on the question when the editor was opened from the reports queue; `null` hides the checkbox. */
  openReports: number | null;
  busy: boolean;
  error?: string | null;
  title?: string;
  onClose: () => void;
  onConfirm: (c: SaveChoice) => void;
}) {
  const s = t.contentAdmin.editor.save;
  const k = t.contentAdmin.editor.versions.kind;
  const [kind, setKind] = useState<ChangeKind>('OTHER');
  const [note, setNote] = useState('');
  const [close, setClose] = useState(true);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setNote('');
      setTouched(false);
      setClose(true);
    }
  }, [open]);
  const missing = note.trim() === '';

  return (
    <Dialog open={open} onClose={onClose} title={title ?? s.dialogTitle} wide>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (missing || busy) return;
          onConfirm({ kind, note: note.trim(), closeReports: openReports !== null && close });
        }}
      >
        <p className="text-ui text-ink-muted">{live ? s.liveHint : s.draftHint}</p>
        <SelectField
          label={s.kind}
          value={kind}
          onChange={(e) => setKind(KINDS.find((x) => x === e.target.value) ?? 'OTHER')}
          options={KINDS.map((x) => ({ value: x, label: k[x] }))}
        />
        <RichTextarea
          label={s.note}
          value={note}
          maxLength={400}
          rows={3}
          error={touched && missing ? s.noteRequired : undefined}
          onChange={(e) => setNote(e.target.value)}
        />
        {openReports !== null && openReports > 0 && (
          <label className="flex min-h-11 items-center gap-3 text-ui text-ink">
            <input
              type="checkbox"
              checked={close}
              onChange={(e) => setClose(e.target.checked)}
              className="size-6 accent-[var(--color-brand)]"
            />
            {s.closeReports} ({openReports})
          </label>
        )}
        {error && <Banner tone="error">{error}</Banner>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? t.common.working : s.confirm}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** OV-22: the correct answer is changing. Says how many submitted exams will show a correction notice; scores never change. */
export function KeyChangeDialog({
  t,
  open,
  impact,
  busy,
  error,
  onBack,
  onConfirm,
}: {
  t: Dict;
  open: boolean;
  impact: number;
  busy: boolean;
  error?: string | null;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const k = t.contentAdmin.editor.key;
  return (
    <Dialog open={open} onClose={onBack} title={k.title} wide>
      <div className="flex flex-col gap-4">
        <p className="text-ui text-ink">
          {impact > 0 ? fmt(k.body, { n: String(impact) }) : k.zero}
        </p>
        {error && <Banner tone="error">{error}</Banner>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onBack}>
            {k.back}
          </Button>
          <Button variant="destructive" disabled={busy} onClick={onConfirm}>
            {busy ? t.common.working : k.confirm}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
