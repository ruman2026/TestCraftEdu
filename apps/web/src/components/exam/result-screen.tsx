'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStudent } from '@/components/student/student-context';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { resultResponseSchema, type ResultResponseDTO } from '@/dto/exam/result';
import { fmt, formatCount } from '@/i18n';
import { numText, scoreText } from './format';

// STU-07 `/exams/attempt/{id}/result`: the post-submission score. Loaded from GET /api/attempts/{id}/result (private,
// no-store); this is the first place correctness appears, and only after the server says the attempt is finished.

type State = ResultResponseDTO | 'loading' | 'error' | 'running';

export function ExamResultScreen({ attemptId, preview }: { attemptId: string; preview?: State }) {
  const { c, lang } = useStudent();
  const t = c.student.exams;
  const r = t.result;
  const [state, setState] = useState<State>(preview ?? 'loading');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const res = await fetch(`/api/attempts/${attemptId}/result`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 409) {
        const j = (await res.json().catch(() => null)) as { code?: string } | null;
        if (j?.code === 'NOT_FINISHED') return setState('running');
      }
      if (!res.ok) throw new Error('result');
      setState(resultResponseSchema.parse(await res.json()));
    } catch {
      setState('error');
    }
  }, [attemptId]);

  useEffect(() => {
    if (preview !== undefined) return;
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load, preview]);

  if (state === 'loading')
    return (
      <DelayedSkeleton label={r.building}>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </div>
      </DelayedSkeleton>
    );
  if (state === 'error')
    return (
      <ErrorState
        message={t.error}
        referenceLabel={t.reference}
        action={<Button onClick={() => void load()}>{c.common.retry}</Button>}
      />
    );
  if (state === 'running')
    return (
      <div className="flex flex-col gap-4" data-testid="result-running">
        <p className="text-ui text-ink-muted">{r.notFinished}</p>
        <LinkButton href={`/exams/attempt/${attemptId}`}>{t.hub.resume}</LinkButton>
      </div>
    );
  if (state.state === 'WAITING')
    return (
      <div className="flex flex-col gap-4" data-testid="result-waiting">
        <h1 className="text-title text-ink">{state.examTitle}</h1>
        <p className="text-ui text-ink-muted">
          {fmt(r.waiting, {
            time: new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: 'Asia/Dhaka',
            }).format(new Date(state.releaseAt)),
          })}
        </p>
        <LinkButton href="/exams" variant="secondary">
          {r.home}
        </LinkButton>
      </div>
    );

  const d = state;
  const empty = d.status === 'EXPIRED_EMPTY' || d.correctCount + d.wrongCount === 0;
  return (
    <div className="flex flex-col gap-5" data-testid="exam-result">
      <h1 className="text-title text-ink">{d.examTitle}</h1>
      <section aria-label={r.title} className="flex flex-col gap-1">
        <p className="num text-[32px] leading-10 font-semibold text-ink" data-testid="result-score">
          {scoreText(r.score, d.scoreTotal, d.maxScore, lang)}
        </p>
        <p className="text-ui text-ink-muted">
          {r.correct} {formatCount(d.correctCount, lang)} · {r.wrong}{' '}
          {formatCount(d.wrongCount, lang)} · {r.unanswered} {formatCount(d.unansweredCount, lang)}
          {d.negativeTotal > 0 && <> {fmt(r.negative, { n: numText(d.negativeTotal, lang) })}</>}
        </p>
        <p className="text-caption text-ink-muted">
          {fmt(r.timeUsed, { n: formatCount(Math.max(1, Math.round(d.secondsUsed / 60)), lang) })}
        </p>
      </section>
      {empty && <EmptyState message={`${r.empty}. ${r.emptyHint}`} />}
      {d.lateSyncApplied && <Banner tone="info">{r.lateSync}</Banner>}
      {d.mayUpdate && <Banner tone="info">{r.mayUpdate}</Banner>}

      {d.chapters.length > 0 && (
        <section aria-labelledby="res-chapters" className="flex flex-col gap-2">
          <h2 id="res-chapters" className="text-section text-ink">
            {r.chapters}
          </h2>
          <ul className="flex flex-col gap-2">
            {d.chapters.map((ch) => {
              const pct = ch.total === 0 ? 0 : Math.round((ch.correct * 100) / ch.total);
              return (
                <li key={ch.chapterId} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2 text-ui text-ink">
                    <span className="min-w-0 truncate">
                      {c.student.hsc.chapterName
                        .replace('{n}', formatCount(ch.chapterNo, lang))
                        .replace('{name}', ch.nameBn)}
                    </span>
                    <span className="num shrink-0 text-ink-muted">{formatCount(pct, lang)}%</span>
                  </div>
                  <div className="h-2 rounded-pill bg-track" aria-hidden="true">
                    <div className="h-2 rounded-pill bg-brand" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-2">
        {d.wrongCount > 0 && (
          <LinkButton href={`/exams/attempt/${attemptId}/review?f=wrong`} fullWidth>
            {r.reviewMistakes}
          </LinkButton>
        )}
        <LinkButton href={`/exams/attempt/${attemptId}/review`} variant="secondary" fullWidth>
          {r.reviewAll}
        </LinkButton>
        {d.wrongCount > 0 && (
          <LinkButton href="/me/mistakes" variant="ghost" fullWidth>
            {r.practiceMistakes}
          </LinkButton>
        )}
        <LinkButton href="/exams" variant="ghost" fullWidth>
          {r.home}
        </LinkButton>
      </div>
    </div>
  );
}
