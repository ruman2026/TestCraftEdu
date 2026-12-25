'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStudent } from '@/components/student/student-context';
import { LIST_CLASS, ListRow } from '@/components/student/list-row';
import { Banner } from '@/components/ui/banner';
import { LinkButton } from '@/components/ui/button';
import { Button } from '@/components/ui/button';
import { TimerIcon, FileTextIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { hubSchema, type HubDTO } from '@/dto/exam/hub';
import { fmt, formatCount } from '@/i18n';
import { useOnline } from '@/lib/use-online';
import { formatClock } from './live/queue';
import { scoreText, whenText, windowText } from './format';

// STU-03 `/exams`: open attempts, "নিজের পরীক্ষা বানাও", model tests (none until P2-S6b) and recent results. Per student,
// fetched on the client from GET /api/exams/hub (private, no-store).

export function ExamsHubScreen({
  signedIn,
  preview,
}: {
  signedIn: boolean;
  /** Preview gallery / tests: a fixed hub payload instead of the network. */
  preview?: HubDTO | 'loading' | 'error';
}) {
  const { c, lang } = useStudent();
  const t = c.student.exams;
  const online = useOnline();
  const [data, setData] = useState<HubDTO | 'loading' | 'error'>(preview ?? 'loading');

  const load = useCallback(async () => {
    setData('loading');
    try {
      const res = await fetch('/api/exams/hub', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error('hub');
      setData(hubSchema.parse(await res.json()));
    } catch {
      setData('error');
    }
  }, []);
  useEffect(() => {
    if (preview !== undefined || !signedIn) return;
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load, preview, signedIn]);

  return (
    <div className="flex flex-col gap-6" data-testid="exams-hub">
      <div className="flex flex-col gap-2">
        <h1 className="text-title text-ink">{t.title}</h1>
        <p className="text-ui text-ink-muted">{t.hub.description}</p>
      </div>
      {!online && <Banner tone="offline">{t.offline}</Banner>}

      {!signedIn ? (
        <section className="flex flex-col gap-3" data-testid="exams-guest">
          <h2 className="text-section text-ink">{t.hub.guestTitle}</h2>
          <p className="text-ui text-ink-muted">{t.hub.guestBody}</p>
          <LinkButton href="/login?next=%2Fexams">{c.student.sheet.email}</LinkButton>
        </section>
      ) : data === 'loading' ? (
        <DelayedSkeleton label={t.loading}>
          <div className="flex flex-col gap-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </DelayedSkeleton>
      ) : data === 'error' ? (
        <ErrorState
          message={t.error}
          referenceLabel={t.reference}
          action={<Button onClick={() => void load()}>{c.common.retry}</Button>}
        />
      ) : (
        <>
          {data.open.length > 0 && (
            <section aria-labelledby="exams-open" className="flex flex-col gap-2">
              <h2 id="exams-open" className="text-section text-ink">
                {t.hub.openTitle}
              </h2>
              <ul className={LIST_CLASS}>
                {data.open.map((o) => {
                  const secs = Math.max(
                    0,
                    Math.ceil((Date.parse(o.deadlineAt) - Date.parse(data.serverNow)) / 1000),
                  );
                  return (
                    <ListRow
                      key={o.attemptId}
                      href={`/exams/attempt/${o.attemptId}`}
                      Icon={TimerIcon}
                      title={o.examTitle}
                      hint={`${t.hub.resume} · ${fmt(t.hub.left, { time: formatClock(secs) })}`}
                    />
                  );
                })}
              </ul>
            </section>
          )}

          <LinkButton href="/exams/new" fullWidth>
            {t.hub.createOwn}
          </LinkButton>

          <section aria-labelledby="exams-model" className="flex flex-col gap-2">
            <h2 id="exams-model" className="text-section text-ink">
              {t.hub.modelTitle}
            </h2>
            {data.modelTests.length === 0 ? (
              <EmptyState message={t.hub.noModel} />
            ) : (
              <ul className={LIST_CLASS} data-testid="model-tests">
                {data.modelTests.map((m) => (
                  <ListRow
                    key={m.examId}
                    href={`/exams/${m.examId}`}
                    Icon={FileTextIcon}
                    title={m.title}
                    badges={[
                      ...(m.ranked ? [t.hub.ranked] : []),
                      ...(m.premium ? [t.hub.premium] : []),
                    ]}
                    hint={[
                      windowText(m.windowStartAt, m.windowEndAt, lang, t.hub.window),
                      fmt(t.hub.modelMeta, {
                        count: formatCount(m.questionCount, lang),
                        minutes: formatCount(m.durationMinutes, lang),
                      }),
                    ].join(' · ')}
                  />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="exams-past" className="flex flex-col gap-2">
            <h2 id="exams-past" className="text-section text-ink">
              {t.hub.pastTitle}
            </h2>
            {data.past.length === 0 ? (
              <EmptyState message={t.hub.noPast} />
            ) : (
              <ul className={LIST_CLASS}>
                {data.past.map((p) => (
                  <ListRow
                    key={p.attemptId}
                    href={`/exams/attempt/${p.attemptId}/result`}
                    Icon={FileTextIcon}
                    title={p.examTitle}
                    hint={
                      p.releaseAt !== null
                        ? fmt(t.hub.waitingResult, { when: whenText(p.releaseAt, lang) })
                        : p.status === 'EXPIRED_EMPTY'
                          ? t.hub.emptyResult
                          : scoreText(t.result.score, p.scoreTotal ?? 0, p.maxScore, lang)
                    }
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
