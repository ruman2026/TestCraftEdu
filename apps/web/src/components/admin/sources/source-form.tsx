'use client';

import { useState } from 'react';
import type { Dict } from '@/i18n';
import type { SourceOptionsDTO } from '@/dto/admin/exam-sources';
import type { ExamSourceRowDTO } from '@/lib/questions/exam-source-admin';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';

export type SourceSaveResult = { ok: true } | { ok: false; error: string };

const KINDS = ['HSC_BOARD', 'SSC_BOARD', 'ADMISSION', 'TEST_EXAM', 'MODEL_TEST', 'OTHER'] as const;
const SECTIONS = ['MCQ', 'CQ', 'COMBINED'] as const;
type Kind = (typeof KINDS)[number];
type Section = (typeof SECTIONS)[number];

const isBoardKind = (k: Kind) => k === 'HSC_BOARD' || k === 'SSC_BOARD';

/**
 * ADM-11 single-paper form (PRD J.2): add one exam source, or edit the session, date, expected count and citation of an
 * existing one. A board paper is one canonical source and never carries a set code (`board_paper_no_set`), so the set and
 * unit fields are only offered for non-board kinds.
 */
export function SourceFormDialog({
  t,
  open,
  options,
  row,
  onClose,
  onCreate,
  onUpdate,
  onSaved,
  galleryError,
}: {
  t: Dict;
  open: boolean;
  options: SourceOptionsDTO;
  /** The source being edited; `null` adds a new one. */
  row: ExamSourceRowDTO | null;
  onClose: () => void;
  onCreate?: (input: Record<string, unknown>) => Promise<SourceSaveResult>;
  onUpdate?: (input: Record<string, unknown>) => Promise<SourceSaveResult>;
  onSaved?: () => void;
  /** Gallery only: show the "already exists" error. */
  galleryError?: boolean;
}) {
  const s = t.contentAdmin.sources;
  const f = s.form;
  const edit = row !== null;
  const [bodyId, setBodyId] = useState('');
  const [kind, setKind] = useState<Kind>('HSC_BOARD');
  const [year, setYear] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [paperId, setPaperId] = useState('');
  const [section, setSection] = useState<Section>('MCQ');
  const [setCode, setSetCode] = useState('');
  const [unitCode, setUnitCode] = useState('');
  const [session, setSession] = useState(row?.sessionLabel ?? '');
  const [examDate, setExamDate] = useState(row?.examDate ?? '');
  const [expected, setExpected] = useState(
    row?.expectedQuestionCount != null ? String(row.expectedQuestionCount) : '',
  );
  const [citation, setCitation] = useState(row?.citation ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(galleryError ? f.exists : null);

  const board = isBoardKind(kind);
  const yearNo = Number(year);
  const expectedNo = Number(expected);
  const expectedOk =
    expected.trim() === '' ||
    (Number.isInteger(expectedNo) && expectedNo >= 1 && expectedNo <= 1000);
  const valid =
    expectedOk &&
    (edit ||
      (bodyId !== '' &&
        subjectId !== '' &&
        Number.isInteger(yearNo) &&
        yearNo >= 1900 &&
        yearNo <= 2100));
  const papers = options.papers.filter((p) => p.subjectId === subjectId);

  function message(code: string): string {
    switch (code) {
      case 'source_exists':
        return f.exists;
      case 'board_set_not_allowed':
        return f.boardSet;
      case 'invalid':
        return f.invalid;
      case 'not_found':
        return f.notFound;
      case 'forbidden':
        return f.forbidden;
      default:
        return s.failed;
    }
  }

  async function submit() {
    const run = edit ? onUpdate : onCreate;
    if (!run || busy || !valid) return;
    setBusy(true);
    setError(null);
    const common = {
      sessionLabel: session.trim() === '' ? null : session.trim(),
      examDate: examDate === '' ? null : examDate,
      expectedQuestionCount: expected.trim() === '' ? null : expectedNo,
      citation: citation.trim() === '' ? null : citation.trim(),
    };
    try {
      const r = await run(
        edit
          ? { id: row.id, ...common }
          : {
              examBodyId: bodyId,
              examKind: kind,
              examYear: yearNo,
              subjectId,
              section,
              ...(paperId !== '' ? { paperId } : {}),
              ...(!board && setCode.trim() !== '' ? { setCode: setCode.trim() } : {}),
              ...(!board && unitCode.trim() !== '' ? { unitCode: unitCode.trim() } : {}),
              ...common,
            },
      );
      if (r.ok) {
        onSaved?.();
        onClose();
      } else setError(message(r.error));
    } catch {
      setError(s.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={edit ? f.editTitle : f.createTitle} wide>
      <form
        className="flex flex-col gap-4"
        data-testid="source-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {error && <Banner tone="error">{error}</Banner>}
        {edit ? (
          <div className="flex flex-col gap-1 rounded-control bg-tint p-3">
            <p className="text-ui text-ink">
              {row.bodyNameBn} · <span className="num">{row.examYear}</span> · {row.subjectNameBn}
              {row.paperNameBn ? ` · ${row.paperNameBn}` : ''} · {s.section[row.section]}
            </p>
            <p className="text-caption text-ink-muted">{f.identity}</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
              <SelectField
                label={f.body}
                value={bodyId}
                onChange={(e) => setBodyId(e.target.value)}
                options={[
                  { value: '', label: '—' },
                  ...options.bodies.map((b) => ({ value: b.id, label: b.nameBn })),
                ]}
              />
              <SelectField
                label={s.wizard.kind}
                value={kind}
                onChange={(e) => {
                  const next = e.target.value as Kind;
                  setKind(next);
                  if (isBoardKind(next)) {
                    setSetCode('');
                    setUnitCode('');
                  }
                }}
                options={KINDS.map((k) => ({ value: k, label: s.kind[k] }))}
              />
              <TextField
                label={s.wizard.year}
                inputMode="numeric"
                maxLength={4}
                value={year}
                onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
              />
              <SelectField
                label={s.columns.section}
                value={section}
                onChange={(e) => setSection(e.target.value as Section)}
                options={SECTIONS.map((x) => ({ value: x, label: s.section[x] }))}
              />
              <SelectField
                label={s.filters.subject}
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setPaperId('');
                }}
                options={[
                  { value: '', label: '—' },
                  ...options.subjects.map((x) => ({ value: x.id, label: x.nameBn })),
                ]}
              />
              <SelectField
                label={s.filters.paper}
                value={paperId}
                disabled={subjectId === ''}
                onChange={(e) => setPaperId(e.target.value)}
                options={[
                  { value: '', label: f.noPaper },
                  ...papers.map((p) => ({ value: p.id, label: p.nameBn })),
                ]}
              />
            </div>
            {board ? (
              <p className="text-caption text-ink-muted">{s.wizard.boardNote}</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
                <TextField
                  label={f.setCode}
                  maxLength={200}
                  value={setCode}
                  onChange={(e) => setSetCode(e.target.value)}
                />
                <TextField
                  label={f.unitCode}
                  maxLength={200}
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                />
              </div>
            )}
          </>
        )}

        <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
          <TextField
            label={s.wizard.session}
            maxLength={200}
            value={session}
            onChange={(e) => setSession(e.target.value)}
          />
          <TextField
            label={f.examDate}
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
          />
          <TextField
            label={s.wizard.expectedCount}
            inputMode="numeric"
            maxLength={4}
            value={expected}
            error={expectedOk ? undefined : f.invalid}
            onChange={(e) => setExpected(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <TextField
          label={f.citation}
          maxLength={500}
          value={citation}
          onChange={(e) => setCitation(e.target.value)}
        />

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={busy || !valid}>
            {busy ? t.common.working : edit ? f.save : f.create}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
