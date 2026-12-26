'use client';

import { useState } from 'react';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import type { SourceOptionsDTO } from '@/dto/admin/exam-sources';
import type { PlannedSource } from '@/lib/questions/exam-source-admin';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';

export type SourcePreview =
  | { ok: true; rows: PlannedSource[]; toCreate: number; existing: number }
  | { ok: false; error: string };
export type SourceCreate =
  { ok: true; created: number; skipped: PlannedSource[] } | { ok: false; error: string };

const KINDS = ['HSC_BOARD', 'SSC_BOARD', 'ADMISSION', 'TEST_EXAM', 'MODEL_TEST', 'OTHER'] as const;
const SECTIONS = ['MCQ', 'CQ', 'COMBINED'] as const;
type Section = (typeof SECTIONS)[number];
type Kind = (typeof KINDS)[number];
type PaperPlan = Partial<Record<Section, string>>; // section -> expected count text ('' = none)

/** The wire shape both server actions take. Built here so preview and create send exactly the same thing. */
function toInput(
  year: number,
  kind: Kind,
  bodyIds: string[],
  papers: Record<string, PaperPlan>,
  session: string,
) {
  return {
    examYear: year,
    examKind: kind,
    examBodyIds: bodyIds,
    papers: Object.entries(papers)
      .filter(([, secs]) => Object.keys(secs).length > 0)
      .map(([paperId, secs]) => ({
        paperId,
        sections: (Object.entries(secs) as Array<[Section, string]>).map(([section, count]) => {
          const n = Number(count);
          return {
            section,
            expectedQuestionCount: count.trim() !== '' && Number.isInteger(n) && n > 0 ? n : null,
          };
        }),
      })),
    ...(session.trim() !== '' ? { sessionLabel: session.trim() } : {}),
  };
}

/** The input both server actions take. */
export type SourceWizardInput = ReturnType<typeof toInput>;

/**
 * OV-28 "create papers for a new year" (PRD J.2): pick the year, the boards and the papers and sections, preview what
 * would be created and what already exists, then create them in one step. Board papers never carry a set code.
 */
export function SourcesWizard({
  t,
  open,
  options,
  onClose,
  onPreview,
  onCreate,
  onCreated,
  gallery,
}: {
  t: Dict;
  open: boolean;
  options: SourceOptionsDTO;
  onClose: () => void;
  onPreview?: (input: SourceWizardInput) => Promise<SourcePreview>;
  onCreate?: (input: SourceWizardInput) => Promise<SourceCreate>;
  onCreated?: (created: number) => void;
  /** Gallery only: start on a later step with its data. */
  gallery?: {
    step: 'form' | 'preview' | 'done';
    plan?: Extract<SourcePreview, { ok: true }>;
    created?: Extract<SourceCreate, { ok: true }>;
    error?: boolean;
  };
}) {
  const w = t.contentAdmin.sources.wizard;
  const s = t.contentAdmin.sources;
  const [step, setStep] = useState<'form' | 'preview' | 'done'>(gallery?.step ?? 'form');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [kind, setKind] = useState<Kind>('HSC_BOARD');
  const [bodyIds, setBodyIds] = useState<string[]>([]);
  const [papers, setPapers] = useState<Record<string, PaperPlan>>({});
  const [session, setSession] = useState('');
  const [plan, setPlan] = useState<Extract<SourcePreview, { ok: true }> | null>(
    gallery?.plan ?? null,
  );
  const [created, setCreated] = useState<Extract<SourceCreate, { ok: true }> | null>(
    gallery?.created ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(gallery?.error ? w.failed : null);

  const boards = options.bodies.filter((b) => b.isBoard);
  const yearNo = Number(year);
  const yearOk = Number.isInteger(yearNo) && yearNo >= 1900 && yearNo <= 2100;
  const input = () => toInput(yearNo, kind, bodyIds, papers, session);
  const picked = Object.values(papers).some((x) => Object.keys(x).length > 0);
  const valid = yearOk && bodyIds.length > 0 && picked;

  const toggleBody = (id: string) =>
    setBodyIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSection = (paperId: string, section: Section) =>
    setPapers((prev) => {
      const cur = { ...(prev[paperId] ?? {}) };
      if (section in cur) delete cur[section];
      else cur[section] = '';
      return { ...prev, [paperId]: cur };
    });
  const setCount = (paperId: string, section: Section, v: string) =>
    setPapers((prev) => ({
      ...prev,
      [paperId]: { ...(prev[paperId] ?? {}), [section]: v.replace(/\D/g, '') },
    }));

  const fail = (code: string) =>
    code === 'too_many'
      ? w.tooMany
      : code === 'source_archived'
        ? w.archivedItem
        : code === 'forbidden'
          ? t.contentAdmin.list.bulk.forbidden
          : w.failed;

  async function preview() {
    if (!onPreview || busy || !valid) return;
    setBusy(true);
    setError(null);
    try {
      const r = await onPreview(input());
      if (r.ok) {
        setPlan(r);
        setStep('preview');
      } else setError(fail(r.error));
    } catch {
      setError(w.failed);
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    if (!onCreate || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await onCreate(input());
      if (r.ok) {
        setCreated(r);
        setStep('done');
        onCreated?.(r.created);
      } else setError(fail(r.error));
    } catch {
      setError(w.failed);
    } finally {
      setBusy(false);
    }
  }

  function close() {
    onClose();
    setStep('form');
    setPlan(null);
    setCreated(null);
    setError(null);
  }

  const subjects = options.subjects.map((sub) => ({
    ...sub,
    papers: options.papers.filter((p) => p.subjectId === sub.id),
  }));

  return (
    <Dialog open={open} onClose={close} title={w.title} xwide>
      <div className="flex flex-col gap-4" data-testid="sources-wizard">
        {error && <Banner tone="error">{error}</Banner>}

        {step === 'form' && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void preview();
            }}
          >
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
              <TextField
                label={w.year}
                inputMode="numeric"
                value={year}
                maxLength={4}
                onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
              />
              <SelectField
                label={w.kind}
                value={kind}
                onChange={(e) => setKind(KINDS.find((k) => k === e.target.value) ?? 'HSC_BOARD')}
                options={KINDS.map((k) => ({ value: k, label: s.kind[k] }))}
              />
            </div>

            <fieldset className="flex flex-col gap-1">
              <legend className="text-ui text-ink">{w.boards}</legend>
              <div className="flex flex-wrap gap-2 pb-1">
                <Button variant="secondary" onClick={() => setBodyIds(boards.map((b) => b.id))}>
                  {w.allNine}
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-x-4 tablet:grid-cols-3">
                {options.bodies.map((b) => (
                  <label key={b.id} className="flex min-h-11 items-center gap-3 text-ui text-ink">
                    <input
                      type="checkbox"
                      checked={bodyIds.includes(b.id)}
                      onChange={() => toggleBody(b.id)}
                      className="size-5 accent-[var(--color-brand)]"
                    />
                    {b.nameBn}
                  </label>
                ))}
              </div>
              <p className="text-caption text-ink-muted">{w.boardNote}</p>
            </fieldset>

            <fieldset className="flex max-h-[40vh] flex-col gap-3 overflow-y-auto">
              <legend className="text-ui text-ink">{w.papers}</legend>
              {subjects
                .filter((sub) => sub.papers.length > 0)
                .map((sub) => (
                  <div key={sub.id} className="flex flex-col gap-1">
                    <p className="text-caption text-ink-muted">{sub.nameBn}</p>
                    {sub.papers.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-col gap-1 rounded-control border border-hairline p-2"
                      >
                        <p className="text-ui text-ink">{p.nameBn}</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {SECTIONS.map((sec) => {
                            const on = sec in (papers[p.id] ?? {});
                            return (
                              <div key={sec} className="flex items-center gap-2">
                                <label className="flex min-h-11 items-center gap-2 text-ui text-ink">
                                  <input
                                    type="checkbox"
                                    checked={on}
                                    onChange={() => toggleSection(p.id, sec)}
                                    className="size-5 accent-[var(--color-brand)]"
                                  />
                                  {s.section[sec]}
                                </label>
                                {on && (
                                  <input
                                    inputMode="numeric"
                                    value={papers[p.id]?.[sec] ?? ''}
                                    onChange={(e) => setCount(p.id, sec, e.target.value)}
                                    aria-label={`${p.nameBn} ${s.section[sec]} · ${w.expectedCount}`}
                                    placeholder="#"
                                    className="h-11 w-16 rounded-control border-[1.5px] border-control bg-surface px-2 text-ui text-ink"
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
            </fieldset>

            <TextField
              label={w.session}
              value={session}
              maxLength={200}
              onChange={(e) => setSession(e.target.value)}
            />
            {!valid && <p className="text-caption text-ink-muted">{w.pickSomething}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={close}>
                {t.common.cancel}
              </Button>
              <Button type="submit" disabled={busy || !valid || !onPreview}>
                {busy ? t.common.working : w.preview}
              </Button>
            </div>
          </form>
        )}

        {step === 'preview' && plan && (
          <div className="flex flex-col gap-3">
            <p className="text-ui text-ink">{fmt(w.willCreate, { n: String(plan.toCreate) })}</p>
            {plan.existing > 0 && (
              <details>
                <summary className="min-h-11 cursor-pointer py-2 text-ui text-ink-muted">
                  {fmt(w.existing, { n: String(plan.existing) })}
                </summary>
                <ul className="mt-1 flex max-h-48 flex-col gap-1 overflow-y-auto text-caption text-ink-muted">
                  {plan.rows
                    .filter((r) => r.exists)
                    .map((r, i) => (
                      <li key={i}>
                        {r.bodyNameBn} · {r.paperNameBn} · {s.section[r.section]}
                      </li>
                    ))}
                </ul>
              </details>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setStep('form')}>
                {w.back}
              </Button>
              <Button
                disabled={busy || plan.toCreate === 0 || !onCreate}
                onClick={() => void create()}
              >
                {busy ? w.creating : w.create}
              </Button>
            </div>
          </div>
        )}

        {step === 'done' && created && (
          <div className="flex flex-col gap-3">
            <Banner tone="success">
              {fmt(w.done, { n: String(created.created) })}
              {created.skipped.length > 0
                ? ` · ${fmt(w.skippedAfter, { n: String(created.skipped.length) })}`
                : ''}
            </Banner>
            <div className="flex justify-end">
              <Button onClick={close}>{t.common.close}</Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
