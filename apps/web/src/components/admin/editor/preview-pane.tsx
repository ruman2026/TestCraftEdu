'use client';

import { useState } from 'react';
import type { Dict } from '@/i18n';
import type { QuestionForm } from '@/lib/questions/form-model';
import { richLabels } from '@/components/question/question-view';
import { Rich } from '@/components/question/rich';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/states';
import { cn } from '@/components/ui/cn';
import type { PreviewState } from './use-preview';
import type { FieldIssueDTO } from './types';

/** "As students will see it": the server-rendered HTML of the unsaved form (stem, options, explanation or sub-questions). */
export function PreviewPane({
  t,
  form,
  html,
  issues,
  state,
  onRetry,
}: {
  t: Dict;
  form: QuestionForm;
  html: Record<string, string>;
  issues: FieldIssueDTO[];
  state: PreviewState;
  onRetry?: () => void;
}) {
  const p = t.contentAdmin.editor.preview;
  const labels = richLabels({
    scrollMath: t.questions.preview.scrollMath,
    scrollTable: t.questions.preview.scrollTable,
  });
  const [narrow, setNarrow] = useState(true);
  const lang = form.language === 'BN' ? 'bn' : 'en';
  const field = (path: string, fallback: string) =>
    html[path] !== undefined ? (
      <Rich html={html[path]} labels={labels} />
    ) : (
      <p className="whitespace-pre-wrap text-ui text-ink-muted">{fallback}</p>
    );

  return (
    <section aria-label={p.title} className="flex flex-col gap-3" data-testid="editor-preview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-ui text-ink">{p.title}</h2>
        <div role="group" aria-label={p.title} className="flex gap-1">
          <Button
            variant={narrow ? 'secondary' : 'ghost'}
            aria-pressed={narrow}
            onClick={() => setNarrow(true)}
          >
            {p.mobile}
          </Button>
          <Button
            variant={narrow ? 'ghost' : 'secondary'}
            aria-pressed={!narrow}
            onClick={() => setNarrow(false)}
          >
            {p.full}
          </Button>
        </div>
      </div>

      {state === 'loading' && (
        <p role="status" className="text-caption text-ink-muted">
          {p.loading}
        </p>
      )}
      {state === 'error' && (
        <Banner
          tone="error"
          action={
            onRetry ? (
              <Button variant="secondary" onClick={onRetry}>
                {t.common.retry}
              </Button>
            ) : undefined
          }
        >
          {p.failed}
        </Banner>
      )}
      <div className="flex flex-col gap-1" aria-live="polite">
        {issues.length > 0 ? (
          <Banner tone="warning">
            <p>{p.issues}</p>
            <ul className="mt-1 list-disc ps-5 text-caption">
              {issues.map((i, k) => (
                <li key={`${i.path}-${i.code}-${k}`}>
                  <span className="num">{i.path}</span> ·{' '}
                  {i.code === 'BIJOY_DETECTED' ? p.bijoy : i.message}
                </li>
              ))}
            </ul>
          </Banner>
        ) : (
          state === 'ready' && <p className="text-caption text-success-text">{p.fine}</p>
        )}
      </div>

      <div
        lang={lang}
        className={cn(
          'flex flex-col gap-4 rounded-control border border-hairline bg-surface p-3',
          narrow ? 'max-w-[360px]' : 'max-w-none',
        )}
      >
        {state === 'idle' && Object.keys(html).length === 0 && form.stem === '' ? (
          <Skeleton className="h-20" />
        ) : (
          <>
            {field('stem', form.stem)}
            {form.kind === 'MCQ' ? (
              <>
                <ol className="flex flex-col gap-2">
                  {form.options.map((o, i) => (
                    <li
                      key={i}
                      className={cn(
                        'flex gap-2 rounded-control border p-2',
                        form.correct === i + 1
                          ? 'border-success-ui bg-success-tint'
                          : 'border-hairline',
                      )}
                    >
                      <span className="num text-ui text-ink-muted">{i + 1}.</span>
                      <span className="min-w-0 flex-1">{field(`options[${i}].text`, o)}</span>
                      {form.correct === i + 1 && (
                        <span className="text-caption text-success-text">{p.correctMark}</span>
                      )}
                    </li>
                  ))}
                </ol>
                {(html['explanation.concept'] ||
                  html['explanation.reasoning'] ||
                  html['explanation.misconception']) && (
                  <div className="flex flex-col gap-2 border-t border-hairline pt-3">
                    <p className="text-ui text-ink">{t.questions.preview.explanation}</p>
                    {(['concept', 'reasoning', 'misconception'] as const).map((k) =>
                      html[`explanation.${k}`] ? (
                        <div key={k}>
                          <p className="text-caption text-ink-muted">{t.questions.preview[k]}</p>
                          <Rich html={html[`explanation.${k}`] ?? ''} labels={labels} />
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              </>
            ) : (
              <ol className="flex flex-col gap-3">
                {form.subs.map((s, i) => (
                  <li key={s.label} className="flex flex-col gap-1">
                    <p className="text-ui text-ink">
                      {t.questions.preview.cq[s.label]}{' '}
                      <span className="num text-caption text-ink-muted">({s.marks})</span>
                    </p>
                    {field(`subQuestions[${i}].prompt`, s.prompt)}
                    {html[`subQuestions[${i}].answer.text`] && (
                      <div className="border-s-2 border-hairline ps-3">
                        <p className="text-caption text-ink-muted">{t.questions.preview.answer}</p>
                        <Rich html={html[`subQuestions[${i}].answer.text`] ?? ''} labels={labels} />
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </section>
  );
}
