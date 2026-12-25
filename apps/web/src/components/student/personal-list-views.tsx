'use client';

import Link from 'next/link';
import { useCallback, useRef, useState } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import {
  bookmarkListSchema,
  mistakeListSchema,
  type BookmarkListDTO,
  type MistakeListDTO,
  type PersonalQuestionRow,
} from '@/dto/student/personal';
import { practiceHref } from '@/dto/student/practice-session';
import { hscPaperName } from '@/lib/hsc-nav';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import { dhakaKey, addDays } from '@/lib/personal/streak';
import type { StudentCopy } from './copy';
import { LIST_CLASS } from './list-row';
import { STICKY_ACTIONS } from './sticky-actions';
import { useStudent } from './student-context';

// STU-11 My Mistakes and STU-12 Bookmarks (PRD C.6, C.7). Server-rendered first page (the page authorizes first), then
// "আরও দেখাও" and the subject chips use the private list APIs. Each row is the current stem excerpt, where it sits, and
// "সরাও" (with an Undo toast for mistakes). No answers anywhere.

type Kind = 'mistakes' | 'bookmarks';
type Data = MistakeListDTO | BookmarkListDTO;
type Row = Data['items'][number];

export type PersonalListPreview = { state?: 'offline' | 'error'; toast?: boolean };

function whenLabel(iso: string, c: StudentCopy, lang: Lang, now: Date): string {
  const p = c.student.personal.list;
  const day = dhakaKey(new Date(iso));
  const today = dhakaKey(now);
  if (day === today) return p.today;
  if (day === addDays(today, -1)) return p.yesterday;
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(iso));
}

function rowWhere(r: PersonalQuestionRow, c: StudentCopy): string {
  const parts: string[] = [];
  if (r.subject && r.paper) parts.push(hscPaperName(r.subject, r.paper, c.student));
  if (r.chapter) parts.push(r.chapter.nameBn);
  return parts.join(' · ');
}

export function PersonalListView({
  kind,
  initial,
  subject,
  now,
  preview,
}: {
  kind: Kind;
  initial: Data;
  /** The active subject chip (slug), if any. */
  subject?: string;
  /** Server time, so "আজ / গতকাল" is the same on first paint (ISO). */
  now: string;
  preview?: PersonalListPreview;
}) {
  const { lang, c } = useStudent();
  const p = c.student.personal;
  const k = p[kind];
  const online = useOnline();
  const offline = preview?.state === 'offline' || !online;
  const [items, setItems] = useState<Row[]>(initial.items);
  const [count, setCount] = useState(initial.count);
  const [next, setNext] = useState(initial.nextCursor);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(preview?.state === 'error');
  const [toast, setToast] = useState<{ row: Row; index: number } | null>(
    preview?.toast && initial.items[0] ? { row: initial.items[0], index: 0 } : null,
  );
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nowDate = new Date(now);
  const limit = kind === 'bookmarks' ? (initial as BookmarkListDTO).limit : null;
  const base = kind === 'mistakes' ? '/me/mistakes' : '/me/bookmarks';
  const api = kind === 'mistakes' ? '/api/mistakes' : '/api/bookmarks';

  const more = useCallback(async () => {
    if (!next) return;
    setBusy('more');
    setFailed(false);
    try {
      const q = new URLSearchParams({ cursor: next });
      if (subject) q.set('subject', subject);
      const res = await fetch(`${api}?${q.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const body: unknown = await res.json().catch(() => null);
      const parsed = (kind === 'mistakes' ? mistakeListSchema : bookmarkListSchema).safeParse(body);
      if (!res.ok || !parsed.success) throw new Error('bad');
      setItems((have) => {
        const known = new Set(have.map((r) => r.publicCode));
        return [...have, ...(parsed.data.items as Row[]).filter((r) => !known.has(r.publicCode))];
      });
      setNext(parsed.data.nextCursor);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }, [api, kind, next, subject]);

  const remove = async (row: Row, index: number) => {
    setBusy(row.publicCode);
    setFailed(false);
    try {
      const res = await fetch(`${api}/${row.publicCode}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('bad');
      setItems((have) => have.filter((r) => r.publicCode !== row.publicCode));
      setCount((n) => Math.max(0, n - 1));
      if (kind === 'mistakes') {
        setToast({ row, index });
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(null), 8000);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  const undo = async () => {
    if (!toast) return;
    const { row, index } = toast;
    setBusy('undo');
    try {
      const res = await fetch(`${api}/${row.publicCode}`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('bad');
      setItems((have) => {
        const copy = [...have];
        copy.splice(Math.min(index, copy.length), 0, row);
        return copy;
      });
      setCount((n) => n + 1);
      setToast(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  const chips = [{ slug: undefined, nameBn: p.list.allSubjects }, ...initial.subjects];
  const practice = practiceHref(subject ? { source: kind, subject } : { source: kind });
  const countText =
    kind === 'mistakes'
      ? fmt(p.mistakes.count, { n: formatCount(count, lang) })
      : limit === null
        ? fmt(p.bookmarks.count, { n: formatCount(count, lang) })
        : fmt(p.bookmarks.limit, { n: formatCount(count, lang), limit: formatCount(limit, lang) });
  const atLimit = kind === 'bookmarks' && limit !== null && count >= limit;

  return (
    <div className="flex flex-col gap-6" data-testid={`personal-${kind}`}>
      <div className="flex flex-col gap-2">
        <h1 className="text-title text-ink">{k.title}</h1>
        <p className="num text-ui text-ink-muted" data-testid="personal-count">
          {limit !== null && kind === 'bookmarks' ? (
            <>
              <span aria-hidden="true">{countText}</span>
              <span className="sr-only">
                {fmt(p.bookmarks.limitLabel, {
                  n: formatCount(count, lang),
                  limit: formatCount(limit, lang),
                })}
              </span>
            </>
          ) : (
            countText
          )}
        </p>
        {atLimit && <Banner tone="warning">{p.bookmarks.limitReached}</Banner>}
      </div>

      {count > 0 && (
        <div className={STICKY_ACTIONS}>
          <LinkButton href={practice} variant="primary" fullWidth>
            {k.practice}
          </LinkButton>
        </div>
      )}

      {offline && <Banner tone="offline">{p.list.offline}</Banner>}

      {initial.subjects.length > 0 && (
        <nav aria-label={p.list.subjectFilter}>
          <ul
            className="flex gap-2 overflow-x-auto pb-1 tablet:flex-wrap"
            data-testid="subject-chips"
          >
            {chips.map((s) => {
              const on = s.slug === subject;
              return (
                <li key={s.slug ?? 'all'} className="shrink-0">
                  <Link
                    href={s.slug ? `${base}?subject=${s.slug}` : base}
                    aria-current={on ? 'true' : undefined}
                    className={cn(
                      'inline-flex min-h-12 items-center rounded-pill border px-4 text-ui',
                      on ? 'border-brand bg-brand-tint text-brand' : 'border-control text-ink',
                    )}
                  >
                    {s.nameBn}
                    {'count' in s && (
                      <span className="num ms-2 text-caption text-ink-muted">
                        {formatCount(s.count, lang)}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {items.length === 0 ? (
        <EmptyState
          message={subject ? k.emptyFilter : k.empty}
          action={
            <LinkButton
              href={kind === 'mistakes' ? '/practice' : STUDENT_ROUTES.search}
              variant="secondary"
            >
              {k.emptyAction}
            </LinkButton>
          }
        />
      ) : (
        <ul className={LIST_CLASS} data-testid="personal-rows">
          {items.map((r, i) => (
            <li
              key={r.publicCode}
              className="flex items-start gap-3 py-3"
              data-testid="personal-row"
            >
              <Link
                href={STUDENT_ROUTES.question(r.publicCode)}
                className="tap flex min-h-12 min-w-0 flex-1 flex-col gap-1 hover:bg-tint"
                aria-label={`${p.list.open}: ${r.excerpt}`}
              >
                <span className="line-clamp-2 text-ui text-ink">{r.excerpt}</span>
                <span className="text-caption text-ink-muted">
                  {rowWhere(r, c)} · {r.type === 'MCQ' ? p.list.mcq : p.list.cq}
                </span>
                {'wrongCount' in r && (
                  <span className="text-caption text-danger-text">
                    {fmt(p.mistakes.wrongTimes, { n: formatCount(r.wrongCount, lang) })} ·{' '}
                    {fmt(p.mistakes.lastWrong, {
                      when: whenLabel(r.lastWrongAt, c, lang, nowDate),
                    })}
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => void remove(r, i)}
                disabled={busy !== null || offline}
                title={offline ? k.offlineAction : undefined}
                className={cn(buttonClass('ghost'), 'shrink-0 px-3')}
                data-testid="remove-row"
              >
                {k.remove}
              </button>
            </li>
          ))}
        </ul>
      )}

      {failed && (
        <ErrorState
          message={k.failed}
          referenceLabel={p.list.reference}
          referenceId={Math.random().toString(36).slice(2, 10)}
          action={
            <Button variant="secondary" onClick={() => void more()}>
              {c.common.retry}
            </Button>
          }
        />
      )}

      {next && (
        <div>
          <Button
            variant="secondary"
            onClick={() => void more()}
            loading={busy === 'more'}
            loadingLabel={c.common.working}
            disabled={offline}
          >
            {p.list.more}
          </Button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-24 z-30 mx-auto flex max-w-[480px] items-center gap-3 rounded-control bg-ink px-4 py-3 text-ui text-surface shadow-sticky"
          data-testid="undo-toast"
        >
          <span className="min-w-0 flex-1">{k.removed}</span>
          <button
            type="button"
            onClick={() => void undo()}
            disabled={busy === 'undo'}
            className="tap min-h-12 shrink-0 px-2 text-ui underline"
          >
            {k.undo}
          </button>
        </div>
      )}
    </div>
  );
}
