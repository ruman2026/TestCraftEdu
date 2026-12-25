'use client';

import Link from 'next/link';
import { fmt, type Lang } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { LinkButton } from '@/components/ui/button';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  RotateCcwIcon,
  XOctagonIcon,
} from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { PaymentHistoryDTO, PaymentRowDTO } from '@/dto/plans/payments';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import { LIST_CLASS } from './list-row';
import { money } from './pricing-views';
import { useStudent } from './student-context';

// STU-17 `/me/payments` (PRD I.3, I.4; UI_PAGE_INVENTORY STU-17). The student's own payments, newest first. Status is an
// icon AND a word (colour is never the only signal). A rejected payment shows the admin's reason and, while the plan can
// still be bought, "আবার জমা দাও" back to STU-16. Rendered by the page after authorization: no client fetching here.

export type PaymentsPreview = { state?: 'loading' | 'offline' | 'error'; delayMs?: number };

const ICON = {
  PENDING: ClockIcon,
  APPROVED: CheckCircleIcon,
  REJECTED: XOctagonIcon,
  REVERSED: RotateCcwIcon,
} as const;

const when = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(iso));

function Row({ p, lang }: { p: PaymentRowDTO; lang: Lang }) {
  const { c } = useStudent();
  const t = c.student.plans.history;
  const Icon = ICON[p.status];
  return (
    <li className="flex flex-col gap-2 py-4" data-testid="payment-row" data-status={p.status}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-ui text-ink">
          {lang === 'bn' ? p.planNameBn : p.planNameEn}
        </span>
        <span className="num shrink-0 text-ui text-ink">{money(p.amountBdt, lang)}</span>
      </div>
      <p className="inline-flex items-center gap-2 text-ui text-ink" data-testid="payment-status">
        <Icon
          size={18}
          className={
            p.status === 'APPROVED'
              ? 'text-success-ui'
              : p.status === 'PENDING'
                ? 'text-ink-muted'
                : 'text-danger-ui'
          }
        />
        {t.status[p.status]}
      </p>
      <p className="text-caption text-ink-muted">
        {t.trx}: <span className="num">{p.trxId}</span> · {when(p.submittedAt, lang)}
      </p>
      {p.status === 'REJECTED' && p.rejectionReason && (
        <p
          className="inline-flex items-start gap-2 text-caption text-danger-text"
          data-testid="payment-reason"
        >
          <AlertTriangleIcon size={16} className="mt-[2px] shrink-0" />
          <span>
            {t.reasonLabel}: {t.reason[p.rejectionReason]}
            {p.rejectionNote ? ` — ${p.rejectionNote}` : ''}
          </span>
        </p>
      )}
      {p.entitlementEndsAt && (
        <p className="text-caption text-ink-muted" data-testid="payment-until">
          {fmt(t.until, { date: when(p.entitlementEndsAt, lang) })}
        </p>
      )}
      {p.status === 'REJECTED' && p.canRetry && (
        <LinkButton href={STUDENT_ROUTES.premium(p.planCode)} variant="secondary">
          {t.retry}
        </LinkButton>
      )}
    </li>
  );
}

export function PaymentsView({
  data,
  preview,
  moreHref,
}: {
  data: PaymentHistoryDTO;
  preview?: PaymentsPreview;
  /** The server-rendered "next page" link (a keyset cursor in the URL). */
  moreHref?: string | null;
}) {
  const { lang, c } = useStudent();
  const t = c.student.plans.history;
  const online = useOnline();
  const offline = preview?.state === 'offline' || !online;

  if (preview?.state === 'loading')
    return (
      <div className="flex flex-col gap-4" data-testid="payments-loading">
        <h1 className="text-title text-ink">{t.title}</h1>
        <DelayedSkeleton delayMs={preview.delayMs ?? 0} label={c.common.working}>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="mt-3 h-24 w-full" />
        </DelayedSkeleton>
      </div>
    );

  return (
    <div className="flex flex-col gap-4" data-testid="payments">
      <h1 className="text-title text-ink">{t.title}</h1>
      {offline && <Banner tone="offline">{c.student.me.offline}</Banner>}
      {preview?.state === 'error' ? (
        <ErrorState
          message={t.failed}
          referenceLabel={t.reference}
          action={
            <LinkButton href={STUDENT_ROUTES.payments} variant="secondary">
              {c.common.retry}
            </LinkButton>
          }
        />
      ) : data.items.length === 0 ? (
        <EmptyState
          message={t.empty}
          action={<LinkButton href={STUDENT_ROUTES.pricing}>{t.emptyAction}</LinkButton>}
        />
      ) : (
        <>
          <ul className={LIST_CLASS} data-testid="payment-list">
            {data.items.map((p) => (
              <Row key={p.id} p={p} lang={lang} />
            ))}
          </ul>
          {moreHref && (
            <Link
              href={moreHref}
              className="tap inline-flex min-h-12 items-center text-ui text-brand underline"
            >
              {t.more}
            </Link>
          )}
        </>
      )}
    </div>
  );
}
