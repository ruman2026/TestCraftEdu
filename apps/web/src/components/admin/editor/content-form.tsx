'use client';

import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import {
  MAX_OPTIONS,
  MIN_OPTIONS,
  type CqForm,
  type McqForm,
  type QuestionForm,
} from '@/lib/questions/form-model';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { issueFor, RichTextarea } from './rich-textarea';
import type { FieldIssueDTO } from './types';

const DIFFICULTY = ['EASY', 'MEDIUM', 'HARD'] as const;
const LEVELS = ['KNOWLEDGE', 'COMPREHENSION', 'APPLICATION', 'HIGHER_ABILITY'] as const;

function Common({
  t,
  form,
  onChange,
  issues,
  disabled,
}: {
  t: Dict;
  form: QuestionForm;
  onChange: (f: QuestionForm) => void;
  issues: FieldIssueDTO[];
  disabled: boolean;
}) {
  const f = t.contentAdmin.editor.form;
  const bijoy = t.contentAdmin.editor.preview.bijoy;
  const lang = form.language === 'BN' ? 'bn' : 'en';
  return (
    <>
      <div className="grid grid-cols-1 gap-3 tablet:grid-cols-3">
        <SelectField
          label={f.language}
          value={form.language}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, language: e.target.value === 'EN' ? 'EN' : 'BN' })}
          options={[
            { value: 'BN', label: f.langBn },
            { value: 'EN', label: f.langEn },
          ]}
        />
        <SelectField
          label={f.difficulty}
          value={form.difficulty}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              ...form,
              difficulty: DIFFICULTY.find((d) => d === e.target.value) ?? '',
            })
          }
          options={[
            { value: '', label: f.none },
            ...DIFFICULTY.map((d) => ({ value: d, label: f[d] })),
          ]}
        />
      </div>
      <RichTextarea
        label={f.stem}
        value={form.stem}
        lang={lang}
        rows={5}
        disabled={disabled}
        error={issueFor(issues, 'stem', bijoy)}
        onChange={(e) => onChange({ ...form, stem: e.target.value })}
      />
    </>
  );
}

function McqFields({
  t,
  form,
  onChange,
  issues,
  disabled,
}: {
  t: Dict;
  form: McqForm;
  onChange: (f: McqForm) => void;
  issues: FieldIssueDTO[];
  disabled: boolean;
}) {
  const f = t.contentAdmin.editor.form;
  const bijoy = t.contentAdmin.editor.preview.bijoy;
  const lang = form.language === 'BN' ? 'bn' : 'en';
  const setOption = (i: number, text: string) =>
    onChange({ ...form, options: form.options.map((o, k) => (k === i ? text : o)) });
  const setNote = (i: number, text: string) =>
    onChange({ ...form, notes: form.notes.map((o, k) => (k === i ? text : o)) });
  const add = () =>
    onChange({ ...form, options: [...form.options, ''], notes: [...form.notes, ''] });
  const remove = (i: number) => {
    const n = i + 1; // 1-based position
    const correct = form.correct > n ? form.correct - 1 : form.correct === n ? 1 : form.correct;
    onChange({
      ...form,
      options: form.options.filter((_, k) => k !== i),
      notes: form.notes.filter((_, k) => k !== i),
      correct,
    });
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-3 tablet:grid-cols-3">
        <SelectField
          label={f.mcqFormat}
          value={form.mcqFormat}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              ...form,
              mcqFormat:
                e.target.value === 'MULTIPLE_COMPLETION' ? 'MULTIPLE_COMPLETION' : 'STANDARD',
            })
          }
          options={[
            { value: 'STANDARD', label: f.STANDARD },
            { value: 'MULTIPLE_COMPLETION', label: f.MULTIPLE_COMPLETION },
          ]}
        />
        <TextField
          label={f.marks}
          inputMode="decimal"
          value={form.marks}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, marks: e.target.value })}
        />
      </div>

      <fieldset className="flex flex-col gap-3" disabled={disabled}>
        <legend className="text-ui text-ink">{f.options}</legend>
        {form.options.map((text, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-control border border-hairline p-3">
            <div className="flex items-start gap-3">
              <label className="mt-1 flex min-h-11 min-w-11 items-center justify-center">
                <input
                  type="radio"
                  name="correct-option"
                  checked={form.correct === i + 1}
                  onChange={() => onChange({ ...form, correct: i + 1 })}
                  aria-label={fmt(f.markCorrect, { n: String(i + 1) })}
                  className="size-6 accent-[var(--color-brand)]"
                />
              </label>
              <div className="min-w-0 flex-1">
                <RichTextarea
                  label={fmt(f.option, { n: String(i + 1) })}
                  value={text}
                  lang={lang}
                  rows={2}
                  error={issueFor(issues, `options[${i}]`, bijoy)}
                  onChange={(e) => setOption(i, e.target.value)}
                />
              </div>
              <Button
                variant="ghost"
                disabled={disabled || form.options.length <= MIN_OPTIONS}
                aria-label={fmt(f.removeOption, { n: String(i + 1) })}
                onClick={() => remove(i)}
              >
                ×
              </Button>
            </div>
            <details>
              <summary className="min-h-11 cursor-pointer py-2 text-caption text-ink-muted">
                {f.optionNote}
              </summary>
              <RichTextarea
                label={f.optionNote}
                hideLabel
                value={form.notes[i] ?? ''}
                lang={lang}
                rows={2}
                onChange={(e) => setNote(i, e.target.value)}
              />
            </details>
          </div>
        ))}
        {issueFor(issues, 'correctOption', bijoy) && (
          <p className="text-caption text-danger-text">
            {issueFor(issues, 'correctOption', bijoy)}
          </p>
        )}
        <div>
          <Button
            variant="secondary"
            disabled={disabled || form.options.length >= MAX_OPTIONS}
            onClick={add}
          >
            {f.addOption}
          </Button>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3" disabled={disabled}>
        <legend className="text-ui text-ink">{f.explanation}</legend>
        <RichTextarea
          label={f.concept}
          value={form.concept}
          lang={lang}
          error={issueFor(issues, 'explanation.concept', bijoy)}
          onChange={(e) => onChange({ ...form, concept: e.target.value })}
        />
        <RichTextarea
          label={f.reasoning}
          value={form.reasoning}
          lang={lang}
          error={issueFor(issues, 'explanation.reasoning', bijoy)}
          onChange={(e) => onChange({ ...form, reasoning: e.target.value })}
        />
        <RichTextarea
          label={f.misconception}
          value={form.misconception}
          lang={lang}
          error={issueFor(issues, 'explanation.misconception', bijoy)}
          onChange={(e) => onChange({ ...form, misconception: e.target.value })}
        />
      </fieldset>
    </>
  );
}

function CqFields({
  t,
  form,
  onChange,
  issues,
  disabled,
}: {
  t: Dict;
  form: CqForm;
  onChange: (f: CqForm) => void;
  issues: FieldIssueDTO[];
  disabled: boolean;
}) {
  const f = t.contentAdmin.editor.form;
  const bijoy = t.contentAdmin.editor.preview.bijoy;
  const lang = form.language === 'BN' ? 'bn' : 'en';
  const setSub = (i: number, patch: Partial<CqForm['subs'][number]>) =>
    onChange({ ...form, subs: form.subs.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="text-ui text-ink">{f.subQuestions}</legend>
      {form.subs.map((s, i) => {
        const name = t.questions.preview.cq[s.label];
        return (
          <div
            key={s.label}
            className="flex flex-col gap-2 rounded-control border border-hairline p-3"
          >
            <p className="text-ui text-ink">{name}</p>
            <RichTextarea
              label={`${name} · ${f.subPrompt}`}
              value={s.prompt}
              lang={lang}
              error={issueFor(issues, `subQuestions[${i}].prompt`, bijoy)}
              onChange={(e) => setSub(i, { prompt: e.target.value })}
            />
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
              <TextField
                label={`${name} · ${f.subMarks}`}
                inputMode="decimal"
                value={s.marks}
                onChange={(e) => setSub(i, { marks: e.target.value })}
              />
              <SelectField
                label={`${name} · ${f.subLevel}`}
                value={s.level}
                onChange={(e) =>
                  setSub(i, { level: LEVELS.find((l) => l === e.target.value) ?? '' })
                }
                options={[
                  { value: '', label: f.none },
                  ...LEVELS.map((l) => ({ value: l, label: t.questions.preview.level[l] })),
                ]}
              />
            </div>
            <RichTextarea
              label={`${name} · ${f.subAnswer}`}
              value={s.answer}
              lang={lang}
              error={issueFor(issues, `subQuestions[${i}].answer`, bijoy)}
              onChange={(e) => setSub(i, { answer: e.target.value })}
            />
          </div>
        );
      })}
      <p className="text-caption text-ink-muted">{f.cqOnlyNoPassage}</p>
    </fieldset>
  );
}

/** The editable fields of ADM-09 / ADM-10 for one question, MCQ or CQ. The form is controlled by the parent. */
export function ContentForm({
  t,
  form,
  onChange,
  issues,
  disabled = false,
}: {
  t: Dict;
  form: QuestionForm;
  onChange: (f: QuestionForm) => void;
  issues: FieldIssueDTO[];
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Common t={t} form={form} onChange={onChange} issues={issues} disabled={disabled} />
      {form.kind === 'MCQ' ? (
        <McqFields t={t} form={form} onChange={onChange} issues={issues} disabled={disabled} />
      ) : (
        <CqFields t={t} form={form} onChange={onChange} issues={issues} disabled={disabled} />
      )}
    </div>
  );
}
