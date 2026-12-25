'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { QuestionBlock, type QuestionContent } from '@/components/question/question-view';
import { useStudent } from '@/components/student/student-context';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { reviewPageSchema, type ReviewItemDTO, type ReviewPageDTO } from '@/dto/exam/result';
import { fmt, formatCount } from '@/i18n';
import { numText } from './format';

// STU-08 `/exams/attempt/{id}/review`: every question with the student's answer, the right answer and the explanation,
// 50 at a time. Post-submission only: GET /api/attempts/{id}/review refuses (409) before finish or release.

type Filter = 'all' | 'wrong' | 'unanswered';

const content = (it: ReviewItemDTO): QuestionContent => ({
  type: 'MCQ',
  language: it.language,
  mcqFormat: it.mcqFormat,
  stemHtml: it.stemHtml,
  stimulus: it.stimulus
    ? { titleBn: it.stimulus.titleBn, bodyHtml: it.stimulus.bodyHtml, range: null }
    : null,
  options: it.options.map((o, i) => ({ position: i + 1, html: o.bodyHtml })),
  subQuestions: [],
});

export function ExamReviewScreen({
  attemptId,
  initialFilter = 'all',
  preview,
}: {
  attemptId: string;
  initialFilter?: Filter;
  preview?: { page: ReviewPageDTO } | 'loading' | 'error' | 'waiting';
}) {
  const { c, lang } = useStudent();
  const t = c.student.exams;
  const rv = t.review;
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [items, setItems] = useState<ReviewItemDTO[]>(
    preview && typeof preview === 'object' ? preview.page.items : [],
  );
  const [meta, setMeta] = useState<ReviewPageDTO | null>(
    preview && typeof preview === 'object' ? preview.page : null,
  );
  const [next, setNext] = useState<number | null>(
    preview && typeof preview === 'object' ? preview.page.nextAfter : 0,
  );
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'waiting' | 'none'>(
    preview === 'loading'
      ? 'loading'
      : preview === 'error'
        ? 'error'
        : preview === 'waiting'
          ? 'waiting'
          : preview
            ? 'idle'
            : 'loading',
  );

  const loadMore = useCallback(async () => {
    if (next === null) return;
    setStatus('loading');
    try {
      const res = await fetch(`/api/attempts/${attemptId}/review?after=${next}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 409) {
        const j = (await res.json().catch(() => null)) as { code?: string } | null;
        return setStatus(j?.code === 'WAITING' ? 'waiting' : 'none');
      }
      if (!res.ok) throw new Error('review');
      const page = reviewPageSchema.parse(await res.json());
      setMeta(page);
      setItems((cur) => [...cur, ...page.items]);
      setNext(page.nextAfter);
      setStatus('idle');
    } catch {
      setStatus('error');
    }
  }, [attemptId, next]);

  useEffect(() => {
    if (preview !== undefined) return;
    const id = setTimeout(() => void loadMore(), 0);
    return () => clearTimeout(id);
    // first page only: later pages come from the button
  }, []);

  const shown = useMemo(
    () =>
      items.filter((it) =>
        filter === 'all'
          ? true
          : filter === 'wrong'
            ? it.isCorrect === false
            : it.isCorrect === null,
      ),
    [items, filter],
  );

  if (status === 'waiting')
    return (
      <EmptyState
        message={rv.waiting}
        action={
          <LinkButton href="/exams" variant="secondary">
            {t.result.home}
          </LinkButton>
        }
      />
    );
  if (status === 'none')
    return (
      <EmptyState
        message={rv.notAvailable}
        action={
          <LinkButton href={`/exams/attempt/${attemptId}/result`} variant="secondary">
            {t.result.title}
          </LinkButton>
        }
      />
    );

  return (
    <div className="flex flex-col gap-4" data-testid="exam-review">
      <h1 className="text-title text-ink">{meta?.examTitle ?? rv.title}</h1>
      <div role="tablist" aria-label={rv.title} className="flex gap-2">
        {(['all', 'wrong', 'unanswered'] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              'tap inline-flex min-h-12 items-center rounded-pill border-[1.5px] px-4 text-ui',
              filter === f
                ? 'border-brand bg-brand-tint text-ink'
                : 'border-control bg-surface text-ink',
            )}
          >
            {f === 'all' ? rv.filterAll : f === 'wrong' ? rv.filterWrong : rv.filterUnanswered}
          </button>
        ))}
      </div>

      {status === 'error' && (
        <ErrorState
          message={t.error}
          referenceLabel={t.reference}
          action={<Button onClick={() => void loadMore()}>{c.common.retry}</Button>}
        />
      )}

      {shown.length === 0 && status === 'idle' && (
        <EmptyState
          message={
            filter === 'wrong'
              ? rv.emptyWrong
              : filter === 'unanswered'
                ? rv.emptyUnanswered
                : rv.notAvailable
          }
        />
      )}

      <ol className="flex flex-col gap-8">
        {shown.map((it) => (
          <li key={it.itemId} data-testid="review-item" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 text-caption text-ink-muted">
              <span className="num">{formatCount(it.position, lang)}</span>
              <span className="num">{fmt(rv.marks, { n: numText(it.awardedMarks, lang) })}</span>
            </div>
            {it.correction && (
              <Banner tone="warning">
                {it.correction.correctedIndex
                  ? fmt(rv.correction, { letter: formatCount(it.correction.correctedIndex, lang) })
                  : rv.correctionPosition}
              </Banner>
            )}
            <QuestionBlock
              content={content(it)}
              labels={c.q}
              lang={lang}
              mode="public"
              overlay={{
                correctPosition: it.correctIndex,
                optionNotes: it.options.flatMap((o, i) =>
                  o.noteHtml ? [{ position: i + 1, noteHtml: o.noteHtml }] : [],
                ),
                explanation: it.explanation
                  ? {
                      conceptHtml: it.explanation.conceptHtml,
                      reasoningHtml: it.explanation.reasoningHtml,
                      misconceptionHtml: it.explanation.misconceptionHtml,
                    }
                  : null,
              }}
              choice={{
                name: `review-${it.itemId}`,
                groupLabel: rv.yourAnswer,
                selected: it.selectedIndex,
                onSelect: () => undefined,
                disabled: true,
                yourAnswer: rv.yourAnswer,
              }}
            />
            {it.selectedIndex === null && (
              <p className="text-caption text-ink-muted">{rv.notAnswered}</p>
            )}
            {!it.examOnly && (
              <Link href={`/q/${it.publicCode}`} className="text-ui text-brand underline">
                {rv.openQuestion}
              </Link>
            )}
          </li>
        ))}
      </ol>

      {status === 'loading' && (
        <DelayedSkeleton label={t.loading}>
          <Skeleton className="h-40 w-full" />
        </DelayedSkeleton>
      )}
      {status === 'idle' && next !== null && (
        <Button variant="secondary" onClick={() => void loadMore()}>
          {rv.more}
        </Button>
      )}
    </div>
  );
}
