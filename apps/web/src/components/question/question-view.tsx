import type { ReactNode } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type { CqLabelDTO, QuestionPreviewDTO } from '@/dto/admin/questions';
import { cn } from '@/components/ui/cn';
import { CheckCircleIcon, XOctagonIcon } from '@/components/ui/icons';
import { Rich, type RichLabels } from './rich';

// The student renderer (DESIGN_SYSTEM §4.4). Pure markup, no state and no data access, so every mode shares it:
// Admin Preview (P1-S8), Public/SEO (P2-S1, `/q/[publicCode]`), and later practice and review.
//
// Content and answers are separate inputs. `QuestionContent` is everything a student may see before answering
// (stem, options, passage, CQ prompts). Answer-bearing data arrives only as a `QuestionOverlay`: the admin preview
// passes it always, the public page only after a successful reveal. A public page that has not revealed has no
// overlay to render, so the answer cannot be in its HTML (PRD K.7); it is dropped at the DTO, never hidden with CSS.

const BN_OPTION = ['ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ'] as const;
const EN_OPTION = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

type PreviewLabels = Dict['questions']['preview'];

/** The labels the renderer reads: a small subset, so client pages can carry both languages cheaply. */
export type QuestionLabels = Pick<
  PreviewLabels,
  | 'correct'
  | 'explanation'
  | 'concept'
  | 'reasoning'
  | 'misconception'
  | 'whyWrong'
  | 'noExplanation'
  | 'stimulus'
  | 'stimulusLead'
  | 'answer'
  | 'marks'
  | 'level'
  | 'cq'
  | 'scrollMath'
  | 'scrollTable'
>;

export function pickQuestionLabels(t: Dict): QuestionLabels {
  const p = t.questions.preview;
  return {
    correct: p.correct,
    explanation: p.explanation,
    concept: p.concept,
    reasoning: p.reasoning,
    misconception: p.misconception,
    whyWrong: p.whyWrong,
    noExplanation: p.noExplanation,
    stimulus: p.stimulus,
    stimulusLead: p.stimulusLead,
    answer: p.answer,
    marks: p.marks,
    level: p.level,
    cq: p.cq,
    scrollMath: p.scrollMath,
    scrollTable: p.scrollTable,
  };
}

export function richLabels(labels: Pick<QuestionLabels, 'scrollMath' | 'scrollTable'>): RichLabels {
  return { scrollMath: labels.scrollMath, scrollTable: labels.scrollTable };
}

export type CognitiveLevel = keyof QuestionLabels['level'];

/** What a student sees before answering. Never carries an answer. */
export interface QuestionContent {
  type: 'MCQ' | 'CQ';
  language: 'BN' | 'EN';
  mcqFormat: 'STANDARD' | 'MULTIPLE_COMPLETION' | null;
  stemHtml: string;
  /** The passage, and the range of passage question numbers for its lead line (omitted when unknown). */
  stimulus: {
    titleBn: string | null;
    bodyHtml: string;
    range: { from: number; to: number } | null;
  } | null;
  options: Array<{ position: number; html: string }>;
  subQuestions: Array<{ label: CqLabelDTO; promptHtml: string; marks: number }>;
}

export interface ExplanationContent {
  conceptHtml: string | null;
  reasoningHtml: string | null;
  misconceptionHtml: string | null;
}

/** Answer-bearing data. Admin preview: always. Public page: only after `POST /api/questions/[code]/reveal`. */
export interface QuestionOverlay {
  correctPosition?: number;
  /** "Why this option" notes, by option position. */
  optionNotes?: Array<{ position: number; noteHtml: string }>;
  explanation?: ExplanationContent | null;
  /** Admin only. */
  cqLevels?: Partial<Record<CqLabelDTO, CognitiveLevel>>;
  cqAnswers?: Partial<Record<CqLabelDTO, string>>;
}

export const optionLetters = (language: 'BN' | 'EN') => (language === 'BN' ? BN_OPTION : EN_OPTION);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-caption font-semibold text-ink-muted">{title}</h3>
      {children}
    </section>
  );
}

/** The passage (উদ্দীপক) box with its lead line; a paper page draws it once above the block's questions. */
export function StimulusBlock({
  s,
  labels,
  lang,
}: {
  s: NonNullable<QuestionContent['stimulus']>;
  labels: QuestionLabels;
  lang: Lang;
}) {
  const rl = richLabels(labels);
  return (
    <section
      aria-label={labels.stimulus}
      data-testid="stimulus"
      className="rounded-[12px] bg-tint p-3 [--rich-bg:var(--color-tint)]"
    >
      {s.range && (
        <p className="mb-2 text-caption text-ink-muted">
          {fmt(labels.stimulusLead, {
            from: formatCount(s.range.from, lang),
            to: formatCount(s.range.to, lang),
          })}
        </p>
      )}
      {s.titleBn && <p className="mb-1 text-ui font-semibold">{s.titleBn}</p>}
      <Rich html={s.bodyHtml} labels={rl} className="text-body" />
    </section>
  );
}

/**
 * Practice mode (STU-02, PUB-07 check): options become real radio inputs (K.9). After a check the overlay carries
 * `correctPosition`; the student's wrong pick is marked with an icon and text, never by colour alone.
 */
export interface McqChoice {
  /** Radio group name, unique per question on the page. */
  name: string;
  /** Accessible name of the radio group. */
  groupLabel: string;
  selected: number | null;
  onSelect: (position: number) => void;
  /** Locked after a check (or while one is in flight). */
  disabled: boolean;
  /** "তোমার উত্তর" on a wrong pick. */
  yourAnswer: string;
}

function ChoiceOptions({
  content,
  overlay,
  labels,
  choice,
}: {
  content: QuestionContent;
  overlay: QuestionOverlay | undefined;
  labels: QuestionLabels;
  choice: McqChoice;
}) {
  const letters = optionLetters(content.language);
  const rl = richLabels(labels);
  const checked = overlay?.correctPosition !== undefined;
  return (
    <div
      role="radiogroup"
      aria-label={choice.groupLabel}
      className="flex flex-col gap-2"
      data-testid="options"
    >
      {content.options.map((o, i) => {
        const correct = overlay?.correctPosition === o.position;
        const picked = choice.selected === o.position;
        const wrongPick = checked && picked && !correct;
        return (
          <label
            key={o.position}
            data-correct={correct ? 'true' : undefined}
            data-picked={picked ? 'true' : undefined}
            className={cn(
              'flex min-h-14 items-center gap-3 rounded-control px-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand',
              choice.disabled ? 'cursor-default' : 'cursor-pointer hover:bg-tint',
              correct
                ? 'border-2 border-success-ui bg-success-tint [--rich-bg:var(--color-success-tint)]'
                : wrongPick
                  ? 'border-2 border-danger-ui bg-danger-tint [--rich-bg:var(--color-danger-tint)]'
                  : picked
                    ? 'border-2 border-brand bg-brand-tint [--rich-bg:var(--color-brand-tint)]'
                    : 'border-[1.5px] border-control bg-surface [--rich-bg:var(--color-surface)]',
            )}
          >
            <input
              type="radio"
              name={choice.name}
              value={o.position}
              checked={picked}
              disabled={choice.disabled}
              onChange={() => choice.onSelect(o.position)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-pill border text-ui',
                picked && !checked ? 'border-brand bg-brand text-on-brand' : 'border-control',
              )}
            >
              {letters[i] ?? String(i + 1)}
            </span>
            <Rich html={o.html} labels={rl} className="min-w-0 flex-1 text-body" />
            {correct && (
              <span className="flex shrink-0 items-center gap-1 text-caption text-success-text">
                <CheckCircleIcon size={18} />
                {labels.correct}
              </span>
            )}
            {wrongPick && (
              <span className="flex shrink-0 items-center gap-1 text-caption text-danger-text">
                <XOctagonIcon size={18} />
                {choice.yourAnswer}
              </span>
            )}
          </label>
        );
      })}
    </div>
  );
}

function McqOptions({
  content,
  overlay,
  labels,
}: {
  content: QuestionContent;
  overlay: QuestionOverlay | undefined;
  labels: QuestionLabels;
}) {
  const letters = optionLetters(content.language);
  const rl = richLabels(labels);
  return (
    <ol className="flex flex-col gap-2" data-testid="options">
      {content.options.map((o, i) => {
        const correct = overlay?.correctPosition === o.position;
        return (
          <li
            key={o.position}
            data-correct={correct ? 'true' : undefined}
            className={cn(
              'flex min-h-14 items-center gap-3 rounded-control px-3 py-2',
              correct
                ? 'border-2 border-success-ui bg-success-tint [--rich-bg:var(--color-success-tint)]'
                : 'border-[1.5px] border-control bg-surface [--rich-bg:var(--color-surface)]',
            )}
          >
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-pill border border-control text-ui"
            >
              {letters[i] ?? String(i + 1)}
            </span>
            <Rich html={o.html} labels={rl} className="min-w-0 flex-1 text-body" />
            {correct && (
              <span className="flex shrink-0 items-center gap-1 text-caption text-success-text">
                <CheckCircleIcon size={18} />
                {labels.correct}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Concept, reasoning and common mistake; `emptyText` when the question has none (admin and student differ). */
export function ExplanationBody({
  explanation,
  labels,
  emptyText,
}: {
  explanation: ExplanationContent | null | undefined;
  labels: QuestionLabels;
  emptyText: string;
}) {
  const e = explanation;
  const rl = richLabels(labels);
  if (!e || !(e.conceptHtml || e.reasoningHtml || e.misconceptionHtml))
    return <p className="text-caption text-ink-muted">{emptyText}</p>;
  return (
    <div className="flex flex-col gap-2">
      {e.conceptHtml && (
        <div>
          <p className="text-caption text-ink-subtle">{labels.concept}</p>
          <Rich html={e.conceptHtml} labels={rl} />
        </div>
      )}
      {e.reasoningHtml && (
        <div>
          <p className="text-caption text-ink-subtle">{labels.reasoning}</p>
          <Rich html={e.reasoningHtml} labels={rl} />
        </div>
      )}
      {e.misconceptionHtml && (
        <div>
          <p className="text-caption text-ink-subtle">{labels.misconception}</p>
          <Rich html={e.misconceptionHtml} labels={rl} />
        </div>
      )}
    </div>
  );
}

/** Per-option notes, lettered like the options (ক খ গ ঘ / A B C D). */
export function WhyWrongList({
  content,
  notes,
  labels,
}: {
  content: Pick<QuestionContent, 'language' | 'options'>;
  notes: NonNullable<QuestionOverlay['optionNotes']>;
  labels: QuestionLabels;
}) {
  const letters = optionLetters(content.language);
  const rl = richLabels(labels);
  return (
    <ul className="flex flex-col gap-2">
      {notes.map((n) => (
        <li key={n.position} className="flex gap-2 text-ui">
          <span className="shrink-0 text-ink-subtle">
            {letters[content.options.findIndex((o) => o.position === n.position)] ?? n.position}.
          </span>
          <Rich html={n.noteHtml} labels={rl} className="min-w-0 flex-1" />
        </li>
      ))}
    </ul>
  );
}

/** Admin Preview: explanation and notes always expanded under the options. */
function AdminExplanation({
  content,
  overlay,
  labels,
}: {
  content: QuestionContent;
  overlay: QuestionOverlay | undefined;
  labels: QuestionLabels;
}) {
  const notes = overlay?.optionNotes ?? [];
  return (
    <div className="flex flex-col gap-4 border-t border-hairline pt-4" data-testid="explanation">
      <Section title={labels.explanation}>
        <ExplanationBody
          explanation={overlay?.explanation}
          labels={labels}
          emptyText={labels.noExplanation}
        />
      </Section>
      {notes.length > 0 && (
        <Section title={labels.whyWrong}>
          <WhyWrongList content={content} notes={notes} labels={labels} />
        </Section>
      )}
    </div>
  );
}

function CqSub({
  s,
  overlay,
  labels,
  lang,
  slot,
}: {
  s: QuestionContent['subQuestions'][number];
  overlay: QuestionOverlay | undefined;
  labels: QuestionLabels;
  lang: Lang;
  slot: ReactNode;
}) {
  const rl = richLabels(labels);
  const level = overlay?.cqLevels?.[s.label];
  const answer = overlay?.cqAnswers?.[s.label];
  return (
    <li
      data-testid={`cq-${s.label}`}
      className="flex flex-col gap-2 rounded-control border border-hairline bg-surface p-3 [--rich-bg:var(--color-surface)]"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-pill border border-control text-ui"
        >
          {labels.cq[s.label]}
        </span>
        <Rich html={s.promptHtml} labels={rl} className="min-w-0 flex-1 text-body" />
        <span className="shrink-0 rounded-pill bg-tint px-2 py-0.5 text-caption text-ink-muted">
          {fmt(labels.marks, { n: formatCount(s.marks, lang) })}
        </span>
      </div>
      {level && <p className="ps-11 text-caption text-ink-subtle">{labels.level[level]}</p>}
      {slot !== undefined
        ? slot
        : answer && (
            <details open className="ps-11">
              <summary className="cursor-pointer text-caption text-ink-muted">
                {labels.answer}
              </summary>
              <Rich html={answer} labels={rl} className="mt-1" />
            </details>
          )}
    </li>
  );
}

export interface QuestionBlockProps {
  content: QuestionContent;
  labels: QuestionLabels;
  lang: Lang;
  overlay?: QuestionOverlay;
  /** `admin` expands the explanation under the options; `public` leaves it to the page (tabs after a reveal). */
  mode: 'admin' | 'public';
  /** Public CQ: what sits under each sub-question (its own "উত্তর দেখো" disclosure, §4.4.4). */
  cqSlot?: (label: CqLabelDTO) => ReactNode;
  /** Practice mode for an MCQ: selectable options (radio inputs). */
  choice?: McqChoice;
}

/** One question block: MCQ, Multiple-Completion, Passage member or CQ (DESIGN_SYSTEM §4.4.1–4.4.4). */
export function QuestionBlock({
  content,
  labels,
  lang,
  overlay,
  mode,
  cqSlot,
  choice,
}: QuestionBlockProps) {
  const rl = richLabels(labels);
  return (
    <article
      lang={content.language === 'BN' ? 'bn' : 'en'}
      data-testid="question-view"
      data-type={content.type}
      data-format={content.mcqFormat ?? undefined}
      className="flex flex-col gap-4"
    >
      {content.stimulus && <StimulusBlock s={content.stimulus} labels={labels} lang={lang} />}
      <div
        className={cn(
          'flex flex-col gap-4',
          content.stimulus && 'border-s-2 border-brand-tint ps-3',
        )}
      >
        {content.type === 'CQ' ? (
          <>
            <section
              aria-label={labels.stimulus}
              className="rounded-[12px] bg-tint p-3 [--rich-bg:var(--color-tint)]"
            >
              <p className="mb-2 text-caption text-ink-muted">{labels.stimulus}</p>
              <Rich html={content.stemHtml} labels={rl} className="text-body" />
            </section>
            <ol className="flex flex-col gap-3">
              {content.subQuestions.map((s) => (
                <CqSub
                  key={s.label}
                  s={s}
                  overlay={overlay}
                  labels={labels}
                  lang={lang}
                  slot={cqSlot ? cqSlot(s.label) : undefined}
                />
              ))}
            </ol>
          </>
        ) : (
          <>
            <Rich html={content.stemHtml} labels={rl} className="text-body" />
            {choice ? (
              <ChoiceOptions content={content} overlay={overlay} labels={labels} choice={choice} />
            ) : (
              <McqOptions content={content} overlay={overlay} labels={labels} />
            )}
            {mode === 'admin' && (
              <AdminExplanation content={content} overlay={overlay} labels={labels} />
            )}
          </>
        )}
      </div>
    </article>
  );
}

// ───────── Admin Preview adapter (ADM-08) ─────────

function adminContent(q: QuestionPreviewDTO): QuestionContent {
  const orders = q.stimulus?.members.map((m) => m.order) ?? [];
  return {
    type: q.type,
    language: q.language,
    mcqFormat: q.mcqFormat,
    stemHtml: q.stemHtml,
    stimulus: q.stimulus
      ? {
          titleBn: q.stimulus.titleBn,
          bodyHtml: q.stimulus.bodyHtml,
          range: orders.length ? { from: Math.min(...orders), to: Math.max(...orders) } : null,
        }
      : null,
    options: q.options.map((o) => ({ position: o.position, html: o.html })),
    subQuestions: q.subQuestions.map((s) => ({
      label: s.label,
      promptHtml: s.promptHtml,
      marks: s.marks,
    })),
  };
}

function adminOverlay(q: QuestionPreviewDTO): QuestionOverlay {
  const correct = q.options.find((o) => o.isCorrect);
  return {
    ...(correct ? { correctPosition: correct.position } : {}),
    optionNotes: q.options.flatMap((o) =>
      o.noteHtml ? [{ position: o.position, noteHtml: o.noteHtml }] : [],
    ),
    explanation: q.explanation,
    cqLevels: Object.fromEntries(
      q.subQuestions.flatMap((s) => (s.cognitiveLevel ? [[s.label, s.cognitiveLevel]] : [])),
    ),
    cqAnswers: Object.fromEntries(
      q.subQuestions.flatMap((s) => (s.answerHtml ? [[s.label, s.answerHtml]] : [])),
    ),
  };
}

/** One question exactly as a student sees it. This admin preview adds the key, explanations and CQ answers. */
export function QuestionView({ q, t, lang }: { q: QuestionPreviewDTO; t: Dict; lang: Lang }) {
  return (
    <QuestionBlock
      content={adminContent(q)}
      overlay={adminOverlay(q)}
      labels={pickQuestionLabels(t)}
      lang={lang}
      mode="admin"
    />
  );
}
