'use client';

import Link from 'next/link';
import { fmt, type Lang } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { LinkButton } from '@/components/ui/button';
import {
  CheckCircleIcon,
  CircleIcon,
  ClockIcon,
  InfoIcon,
  XOctagonIcon,
} from '@/components/ui/icons';
import { cn } from '@/components/ui/cn';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { MyReportRow, MyReportsDTO, ReportStatusValue } from '@/dto/student/reports';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import type { StudentCopy } from './copy';
import { LIST_CLASS } from './list-row';
import { useStudent } from './student-context';

// STU-13 "My reports" (PRD C.8): the student's own reports with the status as an icon AND text (never colour alone), the
// category, the question excerpt (a link while the question is public) and the reply staff left. The first page is
// server-rendered by the page (which authorizes first); "আরও দেখাও" is a plain link to the next cursor, so there is no
// client data fetching to fail or leak.

export type MyReportsPreview = {
  state?: 'loading' | 'offline' | 'error';
  /** Loading only: skeleton delay in ms (the route's loading.tsx uses 300 per K.8; the gallery shows it at once). */
  delayMs?: number;
};

const STATUS_ICON: Record<ReportStatusValue, (p: { size?: number }) => React.ReactNode> = {
  OPEN: CircleIcon,
  IN_REVIEW: ClockIcon,
  FIXED: CheckCircleIcon,
  REJECTED: XOctagonIcon,
  DUPLICATE: InfoIcon,
};
const STATUS_TONE: Record<ReportStatusValue, string> = {
  OPEN: 'text-ink-muted',
  IN_REVIEW: 'text-warning-text',
  FIXED: 'text-success-text',
  REJECTED: 'text-ink-muted',
  DUPLICATE: 'text-ink-muted',
};

function whenLabel(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(iso));
}

function Row({ r, c, lang }: { r: MyReportRow; c: StudentCopy; lang: Lang }) {
  const t = c.student.reports;
  const Icon = STATUS_ICON[r.status];
  const body = (
    <>
      <span className="line-clamp-2 text-ui text-ink">{r.excerpt ?? t.hidden}</span>
      <span className="text-caption text-ink-muted">{t.category[r.category]}</span>
    </>
  );
  return (
    <li className="flex flex-col gap-2 py-3" data-testid="report-row">
      {r.publicCode ? (
        <Link
          href={STUDENT_ROUTES.question(r.publicCode)}
          aria-label={`${t.openQuestion}: ${r.excerpt ?? ''}`}
          className="tap flex min-h-12 flex-col gap-1 hover:bg-tint"
        >
          {body}
        </Link>
      ) : (
        <div className="flex min-h-12 flex-col gap-1">{body}</div>
      )}
      <p className={cn('flex items-center gap-2 text-ui', STATUS_TONE[r.status])}>
        <Icon size={18} />
        <span data-testid="report-status">{t.status[r.status]}</span>
        <span className="text-caption text-ink-subtle">
          ·{' '}
          {r.resolvedAt
            ? fmt(t.resolved, { when: whenLabel(r.resolvedAt, lang) })
            : fmt(t.reported, { when: whenLabel(r.createdAt, lang) })}
        </span>
      </p>
      {r.resolutionNote && (
        <p className="rounded-control bg-tint p-3 text-ui text-ink" data-testid="report-note">
          <span className="block text-caption text-ink-muted">{t.note}</span>
          {r.resolutionNote}
        </p>
      )}
    </li>
  );
}

export function MyReportsView({
  data,
  nextHref,
  preview,
}: {
  data: MyReportsDTO;
  /** Link to the next page (server-rendered), or null on the last one. */
  nextHref: string | null;
  preview?: MyReportsPreview;
}) {
  const { lang, c } = useStudent();
  const t = c.student.reports;
  const online = useOnline();
  const offline = preview?.state === 'offline' || !online;

  if (preview?.state === 'loading')
    return (
      <div className="flex flex-col gap-4" data-testid="reports-loading">
        <h1 className="text-title text-ink">{t.title}</h1>
        <DelayedSkeleton delayMs={preview.delayMs ?? 0} label={t.loading}>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </DelayedSkeleton>
      </div>
    );

  return (
    <div className="flex flex-col gap-6" data-testid="my-reports">
      <h1 className="text-title text-ink">{t.title}</h1>
      {offline && <Banner tone="offline">{t.offline}</Banner>}
      {preview?.state === 'error' ? (
        <ErrorState
          message={t.failed}
          referenceLabel={c.student.personal.list.reference}
          referenceId="r7k2m9p4"
          action={
            <LinkButton href={STUDENT_ROUTES.reports} variant="secondary">
              {c.common.retry}
            </LinkButton>
          }
        />
      ) : data.items.length === 0 ? (
        <EmptyState
          message={t.empty}
          action={
            <LinkButton href={STUDENT_ROUTES.search} variant="secondary">
              {t.emptyAction}
            </LinkButton>
          }
        />
      ) : (
        <>
          <ul className={LIST_CLASS} data-testid="report-rows">
            {data.items.map((r) => (
              <Row key={r.id} r={r} c={c} lang={lang} />
            ))}
          </ul>
        </>
      )}
      {nextHref && (
        <div>
          <LinkButton href={nextHref} variant="secondary">
            {t.more}
          </LinkButton>
        </div>
      )}
    </div>
  );
}
