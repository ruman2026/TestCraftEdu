import type { ReactNode } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type { CqSubQuestionDTO, QuestionPreviewDTO } from '@/dto/admin/questions';
import { cn } from '@/components/ui/cn';
import { CheckCircleIcon } from '@/components/ui/icons';
import { Rich, type RichLabels } from './rich';

// The student renderer (DESIGN_SYSTEM §4.4), first used by the admin preview (P1-S8, "Admin Preview" mode).
// Pure markup, no state and no data access, so P2 reuses it for practice, review and the public pages
// (those modes drop the answer-bearing parts at the DTO, never with CSS).

const BN_OPTION = ['ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ'] as const;
const EN_OPTION = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export function richLabels(t: Dict): RichLabels {
  return {
    scrollMath: t.questions.preview.scrollMath,
    scrollTable: t.questions.preview.scrollTable,
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-caption font-semibold text-ink-muted">{title}</h3>
      {children}
    </section>
  );
}

function StimulusBlock({
  q,
  t,
  lang,
  labels,
}: {
  q: NonNullable<QuestionPreviewDTO['stimulus']>;
  t: Dict;
  lang: Lang;
  labels: RichLabels;
}) {
  const orders = q.members.map((m) => m.order);
  const lead = fmt(t.questions.preview.stimulusLead, {
    from: formatCount(Math.min(...orders), lang),
    to: formatCount(Math.max(...orders), lang),
  });
  return (
    <section
      aria-label={t.questions.preview.stimulus}
      data-testid="stimulus"
      className="rounded-[12px] bg-tint p-3 [--rich-bg:var(--color-tint)]"
    >
      <p className="mb-2 text-caption text-ink-muted">{lead}</p>
      {q.titleBn && <p className="mb-1 text-ui font-semibold">{q.titleBn}</p>}
      <Rich html={q.bodyHtml} labels={labels} className="text-body" />
    </section>
  );
}

function McqOptions({ q, t, labels }: { q: QuestionPreviewDTO; t: Dict; labels: RichLabels }) {
  const letters = q.language === 'BN' ? BN_OPTION : EN_OPTION;
  return (
    <ol className="flex flex-col gap-2" data-testid="options">
      {q.options.map((o, i) => {
        const correct = o.isCorrect;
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
            <Rich html={o.html} labels={labels} className="min-w-0 flex-1 text-body" />
            {correct && (
              <span className="flex shrink-0 items-center gap-1 text-caption text-success-text">
                <CheckCircleIcon size={18} />
                {t.questions.preview.correct}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Explanation({ q, t, labels }: { q: QuestionPreviewDTO; t: Dict; labels: RichLabels }) {
  const p = t.questions.preview;
  const e = q.explanation;
  const notes = q.options.filter((o) => o.noteHtml);
  const letters = q.language === 'BN' ? BN_OPTION : EN_OPTION;
  return (
    <div className="flex flex-col gap-4 border-t border-hairline pt-4" data-testid="explanation">
      <Section title={p.explanation}>
        {e && (e.conceptHtml || e.reasoningHtml || e.misconceptionHtml) ? (
          <div className="flex flex-col gap-2">
            {e.conceptHtml && (
              <div>
                <p className="text-caption text-ink-subtle">{p.concept}</p>
                <Rich html={e.conceptHtml} labels={labels} />
              </div>
            )}
            {e.reasoningHtml && (
              <div>
                <p className="text-caption text-ink-subtle">{p.reasoning}</p>
                <Rich html={e.reasoningHtml} labels={labels} />
              </div>
            )}
            {e.misconceptionHtml && (
              <div>
                <p className="text-caption text-ink-subtle">{p.misconception}</p>
                <Rich html={e.misconceptionHtml} labels={labels} />
              </div>
            )}
          </div>
        ) : (
          <p className="text-caption text-ink-muted">{p.noExplanation}</p>
        )}
      </Section>
      {notes.length > 0 && (
        <Section title={p.whyWrong}>
          <ul className="flex flex-col gap-2">
            {notes.map((o) => (
              <li key={o.position} className="flex gap-2 text-ui">
                <span className="shrink-0 text-ink-subtle">
                  {letters[q.options.indexOf(o)] ?? o.position}.
                </span>
                <Rich html={o.noteHtml ?? ''} labels={labels} className="min-w-0 flex-1" />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function CqSub({
  s,
  t,
  lang,
  labels,
}: {
  s: CqSubQuestionDTO;
  t: Dict;
  lang: Lang;
  labels: RichLabels;
}) {
  const p = t.questions.preview;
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
          {p.cq[s.label]}
        </span>
        <Rich html={s.promptHtml} labels={labels} className="min-w-0 flex-1 text-body" />
        <span className="shrink-0 rounded-pill bg-tint px-2 py-0.5 text-caption text-ink-muted">
          {fmt(p.marks, { n: formatCount(s.marks, lang) })}
        </span>
      </div>
      {s.cognitiveLevel && (
        <p className="ps-11 text-caption text-ink-subtle">{p.level[s.cognitiveLevel]}</p>
      )}
      {s.answerHtml && (
        <details open className="ps-11">
          <summary className="cursor-pointer text-caption text-ink-muted">{p.answer}</summary>
          <Rich html={s.answerHtml} labels={labels} className="mt-1" />
        </details>
      )}
    </li>
  );
}

/** One question exactly as a student sees it. This admin preview adds the key, explanations and CQ answers. */
export function QuestionView({ q, t, lang }: { q: QuestionPreviewDTO; t: Dict; lang: Lang }) {
  const labels = richLabels(t);
  return (
    <article
      lang={q.language === 'BN' ? 'bn' : 'en'}
      data-testid="question-view"
      data-type={q.type}
      data-format={q.mcqFormat ?? undefined}
      className="flex flex-col gap-4"
    >
      {q.stimulus && <StimulusBlock q={q.stimulus} t={t} lang={lang} labels={labels} />}
      <div className={cn('flex flex-col gap-4', q.stimulus && 'border-s-2 border-brand-tint ps-3')}>
        {q.type === 'CQ' ? (
          <>
            <section
              aria-label={t.questions.preview.stimulus}
              className="rounded-[12px] bg-tint p-3 [--rich-bg:var(--color-tint)]"
            >
              <p className="mb-2 text-caption text-ink-muted">{t.questions.preview.stimulus}</p>
              <Rich html={q.stemHtml} labels={labels} className="text-body" />
            </section>
            <ol className="flex flex-col gap-3">
              {q.subQuestions.map((s) => (
                <CqSub key={s.label} s={s} t={t} lang={lang} labels={labels} />
              ))}
            </ol>
          </>
        ) : (
          <>
            <Rich html={q.stemHtml} labels={labels} className="text-body" />
            <McqOptions q={q} t={t} labels={labels} />
            <Explanation q={q} t={t} labels={labels} />
          </>
        )}
      </div>
    </article>
  );
}
