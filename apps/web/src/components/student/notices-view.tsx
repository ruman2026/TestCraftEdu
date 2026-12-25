'use client';

import { useState } from 'react';
import { type Lang } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { LinkButton } from '@/components/ui/button';
import { BellIcon, CheckIcon, ChevronDownIcon } from '@/components/ui/icons';
import { ErrorState, EmptyState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { cn } from '@/components/ui/cn';
import { noticeReadSchema, type NoticeListDTO, type NoticeRow } from '@/dto/student/dashboard';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import { useStudent } from './student-context';
import { LIST_CLASS } from './list-row';

// STU-14 `/me/notices` (PRD C.11): active notices for this student, pinned first then newest. The list is rendered by
// the page after authorization; opening a row marks it read (POST, idempotent). The unread marker is a dot AND the
// word "নতুন", never colour alone. A failed mark-read never blocks reading: the row just stays marked new.

export type NoticesPreview = {
  state?: 'loading' | 'offline' | 'error';
  delayMs?: number;
  /** Gallery: ids shown expanded. */
  open?: string[];
};

function whenLabel(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(iso));
}

async function postRead(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/me/notices/${id}/read`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    return res.ok && noticeReadSchema.safeParse(await res.json().catch(() => null)).success;
  } catch {
    return false;
  }
}

export function NoticesView({ data, preview }: { data: NoticeListDTO; preview?: NoticesPreview }) {
  const { lang, c } = useStudent();
  const t = c.student.notices;
  const online = useOnline();
  const offline = preview?.state === 'offline' || !online;
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set(preview?.open ?? []));
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());

  if (preview?.state === 'loading')
    return (
      <div className="flex flex-col gap-4" data-testid="notices-loading">
        <h1 className="text-title text-ink">{t.title}</h1>
        <DelayedSkeleton delayMs={preview.delayMs ?? 0} label={t.loading}>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="mt-3 h-16 w-full" />
          <Skeleton className="mt-3 h-16 w-full" />
        </DelayedSkeleton>
      </div>
    );

  const toggle = (n: NoticeRow) => {
    const opening = !openIds.has(n.id);
    setOpenIds((s) => {
      const next = new Set(s);
      if (opening) next.add(n.id);
      else next.delete(n.id);
      return next;
    });
    if (opening && n.unread && !readIds.has(n.id) && preview === undefined)
      void postRead(n.id).then((ok) => {
        if (ok) setReadIds((s) => new Set(s).add(n.id));
      });
  };

  return (
    <div className="flex flex-col gap-6" data-testid="notices">
      <h1 className="text-title text-ink">{t.title}</h1>
      {offline && <Banner tone="offline">{t.offline}</Banner>}
      {preview?.state === 'error' ? (
        <ErrorState
          message={t.failed}
          referenceLabel={c.student.me.reference}
          referenceId="r7k2m9p4"
          action={
            <LinkButton href={STUDENT_ROUTES.notices} variant="secondary">
              {c.common.retry}
            </LinkButton>
          }
        />
      ) : data.items.length === 0 ? (
        <EmptyState message={t.empty} />
      ) : (
        <ul className={LIST_CLASS} data-testid="notice-list">
          {data.items.map((n) => {
            const open = openIds.has(n.id);
            const unread = n.unread && !readIds.has(n.id);
            return (
              <li key={n.id} data-unread={unread ? 'true' : 'false'} data-testid="notice-row">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`notice-${n.id}`}
                  onClick={() => toggle(n)}
                  className="tap flex min-h-16 w-full items-center gap-3 py-3 text-start hover:bg-tint"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-brand-tint text-brand">
                    <BellIcon size={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className={cn('text-ui text-ink', unread && 'font-semibold')}>
                      {n.title}
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-caption text-ink-muted">
                      <span>{whenLabel(n.startsAt, lang)}</span>
                      {n.pinned && <span>· {t.pinned}</span>}
                      {unread ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-pill bg-brand-tint px-2 text-ink"
                          data-testid="notice-unread"
                        >
                          <span aria-hidden="true" className="size-1.5 rounded-pill bg-brand" />
                          {t.unread}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <CheckIcon size={12} />
                          {t.read}
                        </span>
                      )}
                    </span>
                  </span>
                  <ChevronDownIcon
                    size={20}
                    className={cn('shrink-0 text-ink-subtle', open && 'rotate-180')}
                  />
                </button>
                {open && (
                  <p
                    id={`notice-${n.id}`}
                    className="whitespace-pre-line pb-4 ps-[3.25rem] text-ui text-ink"
                    data-testid="notice-body"
                  >
                    {n.body}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
