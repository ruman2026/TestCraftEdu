'use client';

import Link from 'next/link';
import { fmt, formatCount, type Lang } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { LinkButton } from '@/components/ui/button';
import {
  AlertTriangleIcon,
  BellIcon,
  BookmarkIcon,
  ChevronLeftIcon,
  CreditCardIcon,
  FileTextIcon,
  RotateCcwIcon,
  SmartphoneIcon,
  StarIcon,
  UserIcon,
} from '@/components/ui/icons';
import { cn } from '@/components/ui/cn';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { MeDTO, ProgressDTO } from '@/dto/student/dashboard';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import type { StudentCopy } from './copy';
import { GoalStreakRow } from './home-strips';
import { LIST_CLASS, ListRow } from './list-row';
import { useStudent } from './student-context';

// STU-09 `/me` and STU-10 `/me/progress/[subject]` (PRD C.10). Both pages are server-rendered per student after
// authorization, so there is no client data fetching here to fail or leak. Every figure is also written as text
// (percent, counts), and "weak" is an icon plus a word: colour is never the only signal.

export type MePreview = {
  state?: 'loading' | 'offline' | 'error';
  /** Loading only: skeleton delay in ms (loading.tsx uses 300 per K.8; the gallery shows it at once). */
  delayMs?: number;
};

const pctText = (n: number, lang: Lang) => `${formatCount(n, lang)}%`;

/** A completion bar: a meter for assistive tech, the number beside it for everyone. */
export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-2 w-full overflow-hidden rounded-pill bg-track"
    >
      <div className="h-full rounded-pill bg-brand" style={{ width: `${percent}%` }} />
    </div>
  );
}

function WeakBadge({ c }: { c: StudentCopy }) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-pill bg-warning-tint px-2 text-caption text-warning-text"
      data-testid="weak-badge"
    >
      <AlertTriangleIcon size={14} />
      {c.student.me.weakBadge}
    </span>
  );
}

function PageSkeleton({
  title,
  label,
  delayMs,
}: {
  title: string;
  label: string;
  delayMs: number;
}) {
  return (
    <div className="flex flex-col gap-4" data-testid="me-loading">
      <h1 className="text-title text-ink">{title}</h1>
      <DelayedSkeleton delayMs={delayMs} label={label}>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="mt-3 h-20 w-full" />
        <Skeleton className="mt-3 h-32 w-full" />
      </DelayedSkeleton>
    </div>
  );
}

function RetryError({ c, href }: { c: StudentCopy; href: string }) {
  return (
    <ErrorState
      message={c.student.me.failed}
      referenceLabel={c.student.me.reference}
      referenceId="r7k2m9p4"
      action={
        <LinkButton href={href} variant="secondary">
          {c.common.retry}
        </LinkButton>
      }
    />
  );
}

function examWhen(iso: string | null, lang: Lang): string {
  return iso
    ? new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Dhaka',
      }).format(new Date(iso))
    : '';
}

export function MeView({ data, preview }: { data: MeDTO; preview?: MePreview }) {
  const { lang, c } = useStudent();
  const t = c.student.me;
  const online = useOnline();
  const offline = preview?.state === 'offline' || !online;

  if (preview?.state === 'loading')
    return <PageSkeleton title={t.title} label={t.loading} delayMs={preview.delayMs ?? 0} />;

  const weakest = data.weak[0];
  return (
    <div className="flex flex-col gap-8" data-testid="me">
      <header className="flex flex-col gap-1">
        <h1 className="text-title text-ink">{data.profile.displayName}</h1>
        <p className="text-ui text-ink-muted" data-testid="me-profile">
          {data.plan.isFree
            ? t.planFree
            : fmt(t.planPremium, {
                name: lang === 'bn' ? data.plan.nameBn : data.plan.nameEn,
                date: data.plan.endsAt ? examWhen(data.plan.endsAt, lang) : '',
              })}
          {data.profile.hscYear !== null &&
            ` · ${fmt(t.hscYear, { year: formatCount(data.profile.hscYear, lang).replaceAll(',', '') })}`}
        </p>
      </header>
      {offline && <Banner tone="offline">{t.offline}</Banner>}
      {preview?.state === 'error' ? (
        <RetryError c={c} href={STUDENT_ROUTES.me} />
      ) : (
        <>
          {data.notice && (
            <Link
              href={STUDENT_ROUTES.notices}
              className="tap flex min-h-12 items-center gap-2 rounded-control border border-hairline bg-surface px-3 hover:bg-tint"
              data-testid="me-notice"
            >
              <BellIcon size={18} />
              <span className="min-w-0 flex-1 truncate text-ui text-ink">{data.notice.title}</span>
              {data.notice.unread && (
                <span className="shrink-0 rounded-pill bg-brand-tint px-2 text-caption text-ink">
                  {t.noticeNew}
                </span>
              )}
            </Link>
          )}

          <div className="grid gap-8 desktop:grid-cols-2">
            <div className="flex flex-col gap-8">
              <GoalStreakRow goal={data.goal} streak={data.streak} lang={lang} c={c} />

              <section aria-labelledby="me-weak" className="flex flex-col gap-3">
                <h2 id="me-weak" className="text-section text-ink">
                  {t.weakTitle}
                </h2>
                {weakest ? (
                  <>
                    <ul className={LIST_CLASS} data-testid="weak-list">
                      {data.weak.map((w) => (
                        <li key={w.href} className="flex flex-col gap-1 py-3">
                          <span className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-ui text-ink">
                              {w.chapterNameBn}
                            </span>
                            <WeakBadge c={c} />
                          </span>
                          <span className="text-caption text-ink-muted">
                            {w.subject.nameBn} · {w.paperNameBn}
                          </span>
                          <span className="num text-caption text-ink-muted">
                            {fmt(t.weakAccuracy, {
                              n: formatCount(w.accuracy, lang),
                              answers: formatCount(w.answers, lang),
                            })}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <LinkButton href={weakest.href} fullWidth>
                      {t.practice}: {weakest.chapterNameBn}
                    </LinkButton>
                  </>
                ) : (
                  <p className="text-ui text-ink-muted" data-testid="weak-empty">
                    {t.weakEmpty}
                  </p>
                )}
              </section>
            </div>

            <div className="flex flex-col gap-8">
              <section aria-labelledby="me-subjects" className="flex flex-col gap-3">
                <h2 id="me-subjects" className="text-section text-ink">
                  {t.subjectsTitle}
                </h2>
                {data.subjects.length === 0 ? (
                  <p className="text-ui text-ink-muted">{t.subjectsEmpty}</p>
                ) : (
                  <ul className="flex flex-col gap-1" data-testid="subject-bars">
                    {data.subjects.map((s) => (
                      <li key={s.slug}>
                        <Link
                          href={STUDENT_ROUTES.progress(s.slug)}
                          className="tap flex min-h-14 flex-col justify-center gap-2 hover:bg-tint"
                        >
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0 truncate text-ui text-ink">{s.nameBn}</span>
                            <span className="num shrink-0 text-ui text-ink">
                              {pctText(s.percent, lang)}
                            </span>
                          </span>
                          <ProgressBar
                            percent={s.percent}
                            label={fmt(t.subjectBar, {
                              name: s.nameBn,
                              percent: formatCount(s.percent, lang),
                            })}
                          />
                          <span className="num text-caption text-ink-muted">
                            {fmt(t.subjectCount, {
                              answered: formatCount(s.answered, lang),
                              total: formatCount(s.total, lang),
                            })}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-labelledby="me-exams" className="flex flex-col gap-3">
                <h2 id="me-exams" className="text-section text-ink">
                  {t.examsTitle}
                </h2>
                {data.exams.length === 0 ? (
                  <EmptyState
                    message={t.examsEmpty}
                    action={
                      <LinkButton href="/exams" variant="secondary">
                        {t.examsAction}
                      </LinkButton>
                    }
                  />
                ) : (
                  <ul className={LIST_CLASS} data-testid="me-exams">
                    {data.exams.map((e) => (
                      <li key={e.attemptId}>
                        <Link
                          href={`/exams/attempt/${e.attemptId}/result`}
                          className="tap flex min-h-14 items-center gap-3 py-2 hover:bg-tint"
                        >
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-ui text-ink">{e.title}</span>
                            <span className="text-caption text-ink-muted">
                              {examWhen(e.at, lang)}
                            </span>
                          </span>
                          <span className="num shrink-0 text-ui text-ink">
                            {e.status === 'EXPIRED_EMPTY' || e.status === 'VOIDED'
                              ? t.examNoScore
                              : e.scoreTotal === null
                                ? t.scoreHeld
                                : fmt(t.score, {
                                    n: formatCount(e.scoreTotal, lang),
                                    max: formatCount(e.maxScore, lang),
                                  })}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>

          <section aria-labelledby="me-links" className="flex flex-col gap-2">
            <h2 id="me-links" className="text-section text-ink">
              {t.linksTitle}
            </h2>
            <ul className={LIST_CLASS} data-testid="me-links">
              <ListRow href={STUDENT_ROUTES.bookmarks} Icon={BookmarkIcon} title={t.bookmarks} />
              <ListRow href={STUDENT_ROUTES.mistakes} Icon={RotateCcwIcon} title={t.mistakes} />
              <ListRow
                href={STUDENT_ROUTES.pricing}
                Icon={StarIcon}
                title={c.student.plans.pricing.title}
              />
              <ListRow href={STUDENT_ROUTES.payments} Icon={CreditCardIcon} title={t.payments} />
              <ListRow href={STUDENT_ROUTES.reports} Icon={FileTextIcon} title={t.reports} />
              <ListRow href={STUDENT_ROUTES.notices} Icon={BellIcon} title={t.notices} />
              <ListRow href={STUDENT_ROUTES.settings} Icon={UserIcon} title={t.settings} />
              <ListRow href={STUDENT_ROUTES.devices} Icon={SmartphoneIcon} title={t.devices} />
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

export function ProgressView({ data, preview }: { data: ProgressDTO; preview?: MePreview }) {
  const { lang, c } = useStudent();
  const t = c.student.me;
  const online = useOnline();
  const offline = preview?.state === 'offline' || !online;
  const title = fmt(t.progressTitle, { subject: data.subject.nameBn });

  if (preview?.state === 'loading')
    return <PageSkeleton title={title} label={t.loading} delayMs={preview.delayMs ?? 0} />;

  return (
    <div className="flex flex-col gap-6" data-testid="progress">
      <Link
        href="/me"
        className="tap inline-flex min-h-12 items-center gap-1 self-start text-ui text-brand hover:underline"
      >
        <ChevronLeftIcon size={18} />
        {t.progressBack}
      </Link>
      <h1 className="text-title text-ink">{title}</h1>
      {offline && <Banner tone="offline">{t.offline}</Banner>}
      {preview?.state === 'error' ? (
        <RetryError c={c} href={STUDENT_ROUTES.progress(data.subject.slug)} />
      ) : (
        <>
          {data.answeredTotal === 0 && (
            <EmptyState
              message={t.progressEmpty}
              action={
                <LinkButton href={STUDENT_ROUTES.practice} variant="secondary">
                  {t.progressEmptyAction}
                </LinkButton>
              }
            />
          )}
          {data.papers.map((p) => (
            <section key={p.slug} aria-label={p.nameBn} className="flex flex-col gap-2">
              <h2 className="text-section text-ink">{p.nameBn}</h2>
              <ul className={LIST_CLASS} data-testid="chapter-rows">
                {p.chapters.map((ch) => (
                  <li
                    key={ch.slug}
                    className="flex flex-col gap-2 py-3"
                    data-testid="chapter-row"
                    data-weak={ch.weak ? 'true' : 'false'}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 text-ui text-ink">{ch.nameBn}</span>
                      {ch.weak && <WeakBadge c={c} />}
                    </span>
                    {ch.total === 0 ? (
                      <span className="text-caption text-ink-muted">{t.noQuestions}</span>
                    ) : (
                      <>
                        <ProgressBar
                          percent={ch.percent}
                          label={fmt(t.subjectBar, {
                            name: ch.nameBn,
                            percent: formatCount(ch.percent, lang),
                          })}
                        />
                        <span className="num flex flex-wrap gap-x-3 text-caption text-ink-muted">
                          <span>
                            {fmt(t.chapterDone, {
                              answered: formatCount(ch.answered, lang),
                              total: formatCount(ch.total, lang),
                              percent: formatCount(ch.percent, lang),
                            })}
                          </span>
                          <span className={cn(ch.weak && 'text-warning-text')}>
                            {ch.accuracy === null
                              ? t.accuracyNone
                              : fmt(t.accuracy, { n: formatCount(ch.accuracy, lang) })}
                          </span>
                        </span>
                        <LinkButton href={ch.href} variant="secondary">
                          {t.practice}
                        </LinkButton>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
