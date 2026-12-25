'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import { Button } from '@/components/ui/button';
import {
  BellIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  FlameIcon,
  XIcon,
} from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/states';
import { homeStripsSchema, type HomeStrips } from '@/dto/student/personal';
import type { NoticeLine } from '@/dto/student/dashboard';
import type { StudentCopy } from './copy';
import { useStudent } from './student-context';

// PUB-01 signed-in strips (PRD C.10, K.7): where you stopped, today's goal ring, the streak. The ISR page has none of
// it; this loads GET /api/me/home after hydration. All figures are computed on the server (Asia/Dhaka days).

export type HomeStripsView =
  { kind: 'loading' } | { kind: 'ready'; data: HomeStrips } | { kind: 'error' };

const RING = 44;
const STROKE = 6;
const R = (RING - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

/** The goal ring: the fraction is also written as numbers, so colour and shape are never the only signal. */
export function GoalRing({
  answered,
  goal,
  met,
  lang,
  c,
}: {
  answered: number;
  goal: number;
  met: boolean;
  lang: Lang;
  c: StudentCopy;
}) {
  const p = c.student.personal.home;
  const frac = Math.max(0, Math.min(1, answered / goal));
  return (
    <div
      className="flex items-center gap-4"
      data-testid="goal-ring"
      data-met={met ? 'true' : 'false'}
    >
      <svg
        width={64}
        height={64}
        viewBox={`0 0 ${RING} ${RING}`}
        role="img"
        aria-label={fmt(p.goalLabel, {
          n: formatCount(answered, lang),
          goal: formatCount(goal, lang),
        })}
        className="shrink-0 -rotate-90"
      >
        <circle
          cx={RING / 2}
          cy={RING / 2}
          r={R}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-track"
        />
        <circle
          cx={RING / 2}
          cy={RING / 2}
          r={R}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - frac)}
          className={met ? 'stroke-success-ui' : 'stroke-brand'}
        />
      </svg>
      <div className="flex min-w-0 flex-col">
        <span className="text-caption text-ink-muted">{p.goalTitle}</span>
        <span className="num text-section text-ink">
          {fmt(p.goalProgress, {
            n: formatCount(Math.min(answered, 9999), lang),
            goal: formatCount(goal, lang),
          })}
        </span>
        {met && (
          <span className="inline-flex items-center gap-1 text-caption text-success-text">
            <CheckCircleIcon size={16} />
            {p.goalMet}
          </span>
        )}
      </div>
    </div>
  );
}

const DISMISSED_KEY = 'hsc.notice.dismissed';

/**
 * One line for the newest active pinned notice (PRD C.11): links to the notice list and can be dismissed. Dismissal is
 * remembered on this device only (it hides this notice id, not the notice), so a newer notice shows again.
 */
export function HomeNoticeLine({
  notice,
  c,
  forceHidden,
}: {
  notice: NoticeLine;
  c: StudentCopy;
  forceHidden?: boolean;
}) {
  const n = c.student.notices;
  const [dismissed, setDismissed] = useState(forceHidden === true);
  useEffect(() => {
    try {
      if (localStorage.getItem(DISMISSED_KEY) === notice.id) setDismissed(true);
    } catch {
      /* storage blocked: the line simply stays */
    }
  }, [notice.id]);
  if (dismissed) return null;
  return (
    <div
      className="flex items-center gap-1 rounded-control border border-hairline bg-surface"
      data-testid="home-notice"
    >
      <Link
        href="/me/notices"
        className="tap flex min-h-12 min-w-0 flex-1 items-center gap-2 ps-3 hover:bg-tint"
      >
        <BellIcon size={18} />
        <span className="truncate text-ui text-ink">{notice.title}</span>
        {notice.unread && (
          <span className="shrink-0 rounded-pill bg-brand-tint px-2 text-caption text-ink">
            {n.unread}
          </span>
        )}
      </Link>
      <button
        type="button"
        aria-label={n.dismiss}
        className="tap flex size-12 shrink-0 items-center justify-center text-ink-muted"
        onClick={() => {
          setDismissed(true);
          try {
            localStorage.setItem(DISMISSED_KEY, notice.id);
          } catch {
            /* storage blocked: hidden for this visit only */
          }
        }}
      >
        <XIcon size={18} />
      </button>
    </div>
  );
}

/** Today's goal ring beside the streak pill; shared by Home and STU-09. */
export function GoalStreakRow({
  goal,
  streak,
  lang,
  c,
}: {
  goal: HomeStrips['goal'];
  streak: HomeStrips['streak'];
  lang: Lang;
  c: StudentCopy;
}) {
  const p = c.student.personal.home;
  return (
    <div className="grid gap-4 tablet:grid-cols-2">
      <div className="rounded-control border border-hairline bg-surface p-4">
        <GoalRing answered={goal.answered} goal={goal.goal} met={goal.met} lang={lang} c={c} />
      </div>
      <div
        className="flex items-center gap-4 rounded-control border border-hairline bg-surface p-4"
        data-testid="streak"
      >
        <span className="flex size-16 shrink-0 items-center justify-center rounded-pill bg-warning-tint text-warning-ui">
          <FlameIcon size={28} />
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="text-caption text-ink-muted">{p.streakTitle}</span>
          <span className="num text-section text-ink" data-testid="streak-days">
            {streak.days > 0
              ? fmt(p.streakDays, { n: formatCount(streak.days, lang) })
              : p.streakNone}
          </span>
          <span className="text-caption text-ink-muted">
            {streak.freezeAvailable ? p.streakFreeze : p.streakNoFreeze}
          </span>
        </div>
      </div>
    </div>
  );
}

export function HomeStripsBody({
  view,
  lang,
  c,
  onRetry,
}: {
  view: HomeStripsView;
  lang: Lang;
  c: StudentCopy;
  onRetry?: () => void;
}) {
  const p = c.student.personal.home;
  if (view.kind === 'loading')
    return (
      <div
        className="flex flex-col gap-3"
        role="status"
        aria-busy="true"
        data-testid="home-strips-loading"
      >
        <span className="sr-only">{p.loading}</span>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  if (view.kind === 'error')
    return (
      <div
        className="flex flex-col items-start gap-2"
        role="status"
        data-testid="home-strips-error"
      >
        <p className="text-ui text-ink-muted">{p.error}</p>
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            {c.common.retry}
          </Button>
        )}
      </div>
    );
  const { resume, goal, streak, notice } = view.data;
  return (
    <div className="flex flex-col gap-4" data-testid="home-strips">
      {notice && <HomeNoticeLine notice={notice} c={c} />}
      {resume && (
        <Link
          href={resume.href}
          className="tap flex min-h-16 items-center gap-3 rounded-control border border-hairline bg-surface p-4 hover:bg-tint"
          data-testid="resume-card"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-caption text-ink-muted">{p.resumeTitle}</span>
            <span className="truncate text-ui text-ink">{resume.chapterNameBn}</span>
            <span className="truncate text-caption text-ink-muted">
              {resume.subjectNameBn} · {resume.paperNameBn}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-ui text-brand">
            {p.resumeCta}
            <ChevronRightIcon size={18} />
          </span>
        </Link>
      )}
      <GoalStreakRow goal={goal} streak={streak} lang={lang} c={c} />
    </div>
  );
}

/** Loads the strips for a signed-in student. `preview` fixes the state (gallery, tests). */
export function HomeStripsLive({ preview }: { preview?: HomeStripsView }) {
  const { lang, c } = useStudent();
  const [view, setView] = useState<HomeStripsView>(preview ?? { kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    setView({ kind: 'loading' });
    try {
      const res = await fetch('/api/me/home', { credentials: 'same-origin', cache: 'no-store' });
      const parsed = res.ok ? homeStripsSchema.safeParse(await res.json().catch(() => null)) : null;
      setView(parsed?.success ? { kind: 'ready', data: parsed.data } : { kind: 'error' });
    } catch {
      setView({ kind: 'error' });
    }
  }, []);

  useEffect(() => {
    if (preview) return;
    void load();
  }, [preview, load, attempt]);

  return <HomeStripsBody view={view} lang={lang} c={c} onRetry={() => setAttempt((a) => a + 1)} />;
}
