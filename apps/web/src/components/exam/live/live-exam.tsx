'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { QuestionBlock, type QuestionContent } from '@/components/question/question-view';
import { useStudent } from '@/components/student/student-context';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Dialog } from '@/components/ui/dialog';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  FlagIcon,
  LockIcon,
  SpinnerIcon,
  WifiOffIcon,
} from '@/components/ui/icons';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { AttemptStateDTO, ExamItemDTO } from '@/dto/exam/attempt';
import { fmt, formatCount } from '@/i18n';
import { useOnline } from '@/lib/use-online';
import { claim, getAttempt, saveBatch, submit } from './api';
import { sheetAfterClose, sheetAfterGridSubmit } from './sheets';
import { clearQueue, deviceId, idbAvailable, loadQueue, saveQueue } from './idb';
import {
  acknowledge,
  choose,
  emptyQueue,
  formatClock,
  mergeServer,
  nextBatch,
  pendingCount,
  secondsLeft,
  setOffset,
  toggleMark,
  type QueueState,
} from './queue';

// STU-06 live exam runner (PRD G, DESIGN_SYSTEM §4.4.5/§4.4.6). A client shell around one attempt. The page ships no
// question or answer data: items arrive from GET /api/attempts/{id} (DTO built with an explicit select, no key, no
// explanation) and the student's own choices live in IndexedDB as opaque option keys. This tree must not import any
// post-submission module (lint: no-restricted-imports on components/exam/live).

const BATCH = 50;
const FLUSH_DEBOUNCE_MS = 800;
const FLUSH_INTERVAL_MS = 15_000;

type Phase =
  | { k: 'loading' }
  | { k: 'error' }
  | { k: 'run'; a: AttemptStateDTO }
  | { k: 'superseded'; a: AttemptStateDTO };

/** The queue a preview starts with: the attempt's saved choices, plus any flagged items. */
function previewQueue(p: LivePreview): QueueState {
  const s = emptyQueue(p.attempt.attemptId, p.attempt.attemptId);
  return mergeServer({ ...s, marked: p.marked ?? [] }, p.attempt.saved);
}

function toContent(it: ExamItemDTO): QuestionContent {
  return {
    type: 'MCQ',
    language: it.language,
    mcqFormat: it.mcqFormat,
    stemHtml: it.stemHtml,
    stimulus: it.stimulus
      ? { titleBn: it.stimulus.titleBn, bodyHtml: it.stimulus.bodyHtml, range: null }
      : null,
    options: it.options.map((o, i) => ({ position: i + 1, html: o.bodyHtml })),
    subQuestions: [],
  };
}

const keyToPos = (key: string | null | undefined): number | null =>
  key ? Number(key.slice(1)) : null;

/** Preview gallery and render tests: a fixed attempt, no network, no storage, no timers. */
export interface LivePreview {
  view: 'run' | 'superseded' | 'loading' | 'error';
  attempt: AttemptStateDTO;
  index?: number;
  sheet?: 'grid' | 'submit' | 'leave';
  /** Seconds shown on the clock. */
  left?: number;
  offline?: boolean;
  marked?: string[];
  noStorage?: boolean;
}

export function LiveExam({ attemptId, preview }: { attemptId: string; preview?: LivePreview }) {
  const { c, lang } = useStudent();
  const t = c.student.exams;
  const router = useRouter();
  const onlineNow = useOnline();
  const online = preview ? !preview.offline : onlineNow;

  // A preview renders its fixed attempt on the first pass (so a server render shows it); the real runner loads it.
  const [phase, setPhase] = useState<Phase>(() =>
    preview?.view === 'run' || preview?.view === 'superseded'
      ? { k: preview.view, a: preview.attempt }
      : preview?.view === 'error'
        ? { k: 'error' }
        : { k: 'loading' },
  );
  const [q, setQ] = useState<QueueState | null>(() =>
    preview && (preview.view === 'run' || preview.view === 'superseded')
      ? previewQueue(preview)
      : null,
  );
  const [index, setIndex] = useState(preview?.index ?? 0);
  const [left, setLeft] = useState<number | null>(preview ? (preview.left ?? 1500) : null);
  const [sheet, setSheet] = useState<'none' | 'grid' | 'submit' | 'leave'>(
    preview?.sheet ?? 'none',
  );
  const [needsClaim, setNeedsClaim] = useState(
    preview?.view === 'run' && preview.attempt.deviceStatus === 'OTHER_DEVICE_ACTIVE',
  );
  const [claiming, setClaiming] = useState(false);
  const [claimFailed, setClaimFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [serverTrouble, setServerTrouble] = useState(false);
  const [storageOk, setStorageOk] = useState(!preview?.noStorage);
  const [announce, setAnnounce] = useState('');

  // The latest state for async code (flush loop, timer) without re-creating callbacks.
  const qRef = useRef<QueueState | null>(q);
  const attemptRef = useRef<AttemptStateDTO | null>(
    preview && (preview.view === 'run' || preview.view === 'superseded') ? preview.attempt : null,
  );
  const flushing = useRef(false);
  const submitting_ = useRef(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const announced = useRef<Set<number>>(new Set());
  const device = useRef('');

  const commit = useCallback(
    (next: QueueState) => {
      qRef.current = next;
      setQ(next);
      if (preview) return;
      void saveQueue(next).then((ok) => {
        if (!ok) setStorageOk(false);
      });
    },
    [preview],
  );

  const finish = useCallback(() => {
    void clearQueue(attemptId);
    router.replace(`/exams/attempt/${attemptId}/result`);
  }, [attemptId, router]);

  const supersede = useCallback(() => {
    const a = attemptRef.current;
    if (a) setPhase({ k: 'superseded', a });
  }, []);

  // ───────── sync ─────────
  const flush = useCallback(async (): Promise<boolean> => {
    if (flushing.current) return false;
    flushing.current = true;
    try {
      for (;;) {
        const s = qRef.current;
        const a = attemptRef.current;
        if (!s || !a) return true;
        const batch = nextBatch(s, BATCH);
        if (batch.length === 0) return true;
        const r = await saveBatch(attemptId, device.current, a.leaseEpoch, batch);
        if (r.kind === 'net') {
          setServerTrouble(online);
          return false;
        }
        if (r.kind === 'http') {
          if (r.code === 'DEVICE_SUPERSEDED') supersede();
          else if (r.status === 401 || r.status === 404) setPhase({ k: 'error' });
          return false;
        }
        setServerTrouble(false);
        const cur = qRef.current ?? s;
        commit(
          acknowledge(
            setOffset(cur, Date.parse(r.data.serverNow), Date.now()),
            batch,
            r.data.ackSeq,
          ),
        );
        if (r.data.status !== 'IN_PROGRESS') {
          finish();
          return true;
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [attemptId, commit, finish, online, supersede]);

  const doSubmit = useCallback(
    async (reason: 'USER' | 'TIMER') => {
      if (submitting_.current) return;
      submitting_.current = true;
      setSubmitting(true);
      setSubmitFailed(false);
      const s0 = qRef.current;
      if (s0) commit({ ...s0, submitReason: s0.submitReason ?? reason });
      try {
        await flush();
        const s = qRef.current;
        const a = attemptRef.current;
        if (!s || !a) return;
        const r = await submit(
          attemptId,
          device.current,
          a.leaseEpoch,
          s.idempotencyKey,
          s.submitReason ?? reason,
          nextBatch(s, BATCH),
        );
        if (r.kind === 'ok') {
          finish();
          return;
        }
        if (r.kind === 'http' && r.code === 'DEVICE_SUPERSEDED') {
          supersede();
          return;
        }
        setSubmitFailed(true); // offline or server trouble: stays pending, retried below
      } finally {
        submitting_.current = false;
        setSubmitting(false);
      }
    },
    [attemptId, commit, finish, flush, supersede],
  );

  const scheduleFlush = useCallback(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void flush(), FLUSH_DEBOUNCE_MS);
  }, [flush]);

  // ───────── load ─────────
  const applyAttempt = useCallback(
    async (a: AttemptStateDTO, local: QueueState | null) => {
      attemptRef.current = a;
      let s = local ?? emptyQueue(attemptId, crypto.randomUUID());
      s = setOffset(s, Date.parse(a.serverNow), Date.now());
      s = mergeServer(a.deviceStatus === 'ACTIVE' ? acknowledge(s, [], a.ackSeq) : s, a.saved);
      // keep seq above anything the server holds so a reload never reuses a number
      s = { ...s, nextSeq: Math.max(s.nextSeq, a.ackSeq + 1) };
      commit(s);
      setNeedsClaim(a.deviceStatus === 'OTHER_DEVICE_ACTIVE');
      setPhase({ k: 'run', a });
    },
    [attemptId, commit],
  );

  const load = useCallback(async () => {
    if (preview) return; // fixed on the first render
    setPhase({ k: 'loading' });
    device.current = deviceId();
    const [ok, local] = await Promise.all([idbAvailable(), loadQueue(attemptId)]);
    setStorageOk(ok);
    const r = await getAttempt(attemptId, device.current);
    if (r.kind !== 'ok') {
      setPhase({ k: 'error' });
      return;
    }
    if (r.data.kind === 'FINISHED') {
      finish();
      return;
    }
    await applyAttempt(r.data, local);
  }, [applyAttempt, attemptId, commit, finish, preview]);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  // ───────── lease claim (OV-17) ─────────
  const doClaim = useCallback(async () => {
    setClaiming(true);
    setClaimFailed(false);
    const r = await claim(attemptId, device.current);
    setClaiming(false);
    if (r.kind !== 'ok') {
      setClaimFailed(true);
      return;
    }
    if (r.data.kind === 'FINISHED') {
      finish();
      return;
    }
    await applyAttempt(r.data, qRef.current);
  }, [applyAttempt, attemptId, finish]);

  // ───────── timer ─────────
  const deadlineMs = phase.k === 'run' ? Date.parse(phase.a.deadlineAt) : null;
  const running = phase.k === 'run' && !needsClaim && !preview;
  useEffect(() => {
    if (deadlineMs === null) return;
    if (preview) {
      setLeft(preview.left ?? 1500);
      return;
    }
    const tick = () => {
      const s = secondsLeft(deadlineMs, Date.now(), qRef.current?.offsetMs ?? 0);
      setLeft(s);
      if (!running) return;
      for (const mark of [300, 60]) {
        if (s <= mark && s > 0 && !announced.current.has(mark)) {
          announced.current.add(mark);
          setAnnounce(fmt(t.runner.left, { time: formatClock(s) }));
        }
      }
      if (s === 0 && !submitting_.current) void doSubmit('TIMER');
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadlineMs, running, doSubmit, t.runner.left, preview]);

  // ───────── background sync: interval, online, visibility; retry a pending submit ─────────
  useEffect(() => {
    if (!running) return;
    const kick = () => {
      if (qRef.current?.submitReason) void doSubmit(qRef.current.submitReason);
      else void flush();
    };
    const id = setInterval(kick, FLUSH_INTERVAL_MS);
    const vis = () => document.visibilityState === 'visible' && kick();
    window.addEventListener('online', kick);
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', kick);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [running, flush, doSubmit]);

  // ───────── back button → OV-18 ─────────
  useEffect(() => {
    if (!running) return;
    history.pushState({ exam: attemptId }, '');
    const onPop = () => {
      history.pushState({ exam: attemptId }, '');
      setSheet('leave');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [running, attemptId]);

  // ───────── actions ─────────
  const locked = submitting || (left !== null && left <= 0) || !!q?.submitReason;
  const items = phase.k === 'run' || phase.k === 'superseded' ? phase.a.items : [];
  const item = items[index];

  const pick = useCallback(
    (itemId: string, key: string | null) => {
      const s = qRef.current;
      if (!s || locked) return;
      commit(choose(s, itemId, key, Date.now()));
      scheduleFlush();
    },
    [commit, locked, scheduleFlush],
  );

  const go = useCallback(
    (to: number) => setIndex(Math.min(Math.max(0, to), Math.max(0, items.length - 1))),
    [items.length],
  );

  // keyboard: 1–6 choose, ←/→ move, M mark, G grid
  useEffect(() => {
    if (!running || sheet !== 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
      const cur = items[index];
      if (/^[1-6]$/.test(e.key) && cur) {
        if (Number(e.key) <= cur.options.length) pick(cur.itemId, `k${e.key}`);
      } else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'ArrowRight') go(index + 1);
      else if ((e.key === 'm' || e.key === 'M') && cur && qRef.current)
        commit(toggleMark(qRef.current, cur.itemId));
      else if (e.key === 'g' || e.key === 'G') setSheet('grid');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, sheet, items, index, pick, go, commit]);

  const counts = useMemo(() => {
    const answered = items.filter((it) => q?.choices[it.itemId]).length;
    const marked = q?.marked.filter((id) => items.some((it) => it.itemId === id)).length ?? 0;
    return { answered, unanswered: items.length - answered, marked };
  }, [items, q]);

  // ───────── render ─────────
  if (phase.k === 'loading') {
    return (
      <Chrome>
        <DelayedSkeleton label={t.runner.loading}>
          <div className="mx-auto flex max-w-[720px] flex-col gap-4 p-4">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        </DelayedSkeleton>
      </Chrome>
    );
  }

  if (phase.k === 'error') {
    return (
      <Chrome>
        <div className="mx-auto flex max-w-[480px] flex-col gap-4 p-6" data-testid="exam-error">
          <Banner tone="error">{t.runner.loadFailed}</Banner>
          <Button onClick={() => void load()}>{c.common.retry}</Button>
        </div>
      </Chrome>
    );
  }

  if (phase.k === 'superseded') {
    const lost = q ? pendingCount(q) : 0;
    return (
      <Chrome>
        <div
          className="mx-auto flex max-w-[480px] flex-col gap-4 p-6"
          data-testid="exam-superseded"
        >
          <div className="flex items-center gap-2 text-danger-text">
            <LockIcon size={20} />
            <h1 className="text-section">{t.superseded.title}</h1>
          </div>
          {lost > 0 && (
            <p className="text-ui text-ink-muted">
              {fmt(t.superseded.lost, { n: formatCount(lost, lang) })}
            </p>
          )}
          <Button onClick={() => void load()}>{t.superseded.again}</Button>
        </div>
      </Chrome>
    );
  }

  const a = phase.a;
  const cur = item;
  const total = items.length;
  const urgent = left !== null && left <= 300;
  const pending = q ? pendingCount(q) : 0;
  const pill: 'saved' | 'saving' | 'offline' | 'pending' =
    q?.submitReason && submitFailed
      ? 'pending'
      : !online
        ? 'offline'
        : pending > 0
          ? 'saving'
          : 'saved';
  const lastIndex = index === total - 1;

  return (
    <Chrome>
      <header className="sticky top-0 z-20 bg-surface shadow-sticky">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-2 px-3 tablet:px-4">
          <button
            type="button"
            onClick={() => setSheet('leave')}
            aria-label={t.leaveSheet.leave}
            className="tap flex size-12 shrink-0 items-center justify-center rounded-control text-ink hover:bg-tint"
          >
            <ChevronLeftIcon size={24} />
          </button>
          <p className="min-w-0 flex-1 truncate text-ui text-ink" data-testid="exam-title">
            {a.examTitle}
          </p>
          <p
            className="num shrink-0 text-ui text-ink-muted"
            aria-label={fmt(t.runner.progressLabel, {
              i: formatCount(index + 1, lang),
              n: formatCount(total, lang),
            })}
          >
            {fmt(t.runner.progress, {
              i: formatCount(index + 1, lang),
              n: formatCount(total, lang),
            })}
          </p>
          <p
            className={cn(
              'num flex shrink-0 items-center gap-1 text-[18px] font-semibold',
              urgent ? 'text-warning-text' : 'text-ink',
            )}
            data-testid="exam-timer"
            style={{ fontFamily: 'var(--font-latin)' }}
          >
            {urgent && <ClockIcon size={18} />}
            <span className="sr-only">{t.runner.timeLeft}: </span>
            {left === null ? '--:--' : formatClock(left)}
          </p>
        </div>
        <div className="mx-auto flex max-w-[1280px] justify-end px-3 pb-1 tablet:px-4">
          <SyncPill state={pill} t={t.runner} />
        </div>
      </header>

      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>

      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3 px-4 pt-3">
        {!storageOk && <Banner tone="warning">{t.runner.noStorage}</Banner>}
        {pill === 'pending' && <Banner tone="warning">{t.runner.submitPending}</Banner>}
        {serverTrouble && online && pill !== 'pending' && (
          <Banner tone="warning">{t.runner.serverBanner}</Banner>
        )}
        {a.ranked && <p className="text-caption text-ink-muted">{t.runner.rankedNote}</p>}
        {left !== null && left <= 0 && <Banner tone="info">{t.runner.timeUp}</Banner>}
      </div>

      <main
        id="main"
        className="mx-auto w-full max-w-[720px] flex-1 px-4 pt-4 pb-28"
        data-testid="exam-question"
      >
        {cur && (
          <div className="flex flex-col gap-4" key={cur.itemId}>
            <QuestionBlock
              content={toContent(cur)}
              labels={c.q}
              lang={lang}
              mode="public"
              choice={{
                name: `exam-${cur.itemId}`,
                groupLabel: fmt(t.runner.progressLabel, {
                  i: formatCount(index + 1, lang),
                  n: formatCount(total, lang),
                }),
                selected: keyToPos(q?.choices[cur.itemId]),
                onSelect: (pos) => pick(cur.itemId, `k${pos}`),
                disabled: locked,
                yourAnswer: '',
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={locked}
                aria-pressed={q?.marked.includes(cur.itemId) ?? false}
                onClick={() => q && commit(toggleMark(q, cur.itemId))}
                className="tap inline-flex min-h-12 items-center gap-2 rounded-pill px-4 text-ui text-ink hover:bg-tint disabled:opacity-50"
              >
                <FlagIcon size={20} />
                {q?.marked.includes(cur.itemId) ? t.runner.unmark : t.runner.mark}
              </button>
              {q?.choices[cur.itemId] && (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => pick(cur.itemId, null)}
                  className="tap inline-flex min-h-12 items-center rounded-pill px-4 text-ui text-ink-muted hover:bg-tint disabled:opacity-50"
                >
                  {t.runner.clearAnswer}
                </button>
              )}
              {a.negativeMarking && (
                <span className="text-caption text-ink-muted">{t.runner.negativeNote}</span>
              )}
            </div>
          </div>
        )}
      </main>

      <nav
        aria-label={t.runner.grid}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-hairline bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex h-16 max-w-[720px] items-center gap-2 px-3">
          <Button
            variant="secondary"
            onClick={() => go(index - 1)}
            disabled={index === 0}
            aria-label={t.runner.prev}
          >
            <ChevronLeftIcon size={20} />
          </Button>
          <button
            type="button"
            onClick={() => setSheet('grid')}
            className="tap flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-pill border-[1.5px] border-control px-3 text-ui text-ink hover:bg-tint"
            data-testid="open-grid"
          >
            <span className="truncate">{t.runner.grid}</span>
            <span className="num shrink-0">
              {fmt(t.runner.progress, {
                i: formatCount(counts.answered, lang),
                n: formatCount(total, lang),
              })}
            </span>
          </button>
          {lastIndex ? (
            <Button variant="secondary" onClick={() => setSheet('submit')} disabled={locked}>
              {t.runner.submit}
            </Button>
          ) : (
            <Button onClick={() => go(index + 1)} aria-label={t.runner.next}>
              <ChevronRightIcon size={20} />
            </Button>
          )}
        </div>
      </nav>

      <Dialog
        open={sheet === 'grid'}
        onClose={() => setSheet((s) => sheetAfterClose(s, 'grid'))}
        title={t.grid.title}
        wide
      >
        <ul className="grid grid-cols-5 gap-2" data-testid="exam-grid">
          {items.map((it, i) => {
            const answered = !!q?.choices[it.itemId];
            const marked = q?.marked.includes(it.itemId);
            return (
              <li key={it.itemId}>
                <button
                  type="button"
                  aria-label={fmt(t.grid.jump, { n: formatCount(i + 1, lang) })}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => {
                    go(i);
                    setSheet('none');
                  }}
                  className={cn(
                    'tap num relative flex min-h-12 w-full items-center justify-center rounded-control text-ui',
                    answered
                      ? 'bg-brand-tint text-ink'
                      : 'border-[1.5px] border-control bg-surface text-ink',
                    i === index && 'outline-2 outline-offset-2 outline-brand',
                  )}
                >
                  {formatCount(i + 1, lang)}
                  {answered && (
                    <span
                      aria-hidden="true"
                      className="absolute end-1 bottom-1 size-1.5 rounded-pill bg-brand"
                    />
                  )}
                  {marked && <FlagIcon size={12} className="absolute end-1 top-1" />}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-caption text-ink-muted">
          {t.grid.answered} · {t.grid.unanswered} · {t.grid.marked}
        </p>
        <Button
          variant="secondary"
          fullWidth
          onClick={() => setSheet(sheetAfterGridSubmit)}
          disabled={locked}
          data-testid="grid-submit"
        >
          {t.runner.submit}
        </Button>
      </Dialog>

      <Dialog
        open={sheet === 'submit'}
        onClose={() => !submitting && setSheet((s) => sheetAfterClose(s, 'submit'))}
        title={t.submitSheet.title}
      >
        <p className="text-ui text-ink-muted" data-testid="submit-counts">
          {fmt(t.submitSheet.counts, {
            a: formatCount(counts.answered, lang),
            u: formatCount(counts.unanswered, lang),
            m: formatCount(counts.marked, lang),
          })}
        </p>
        {submitFailed && <Banner tone="warning">{t.submitSheet.failed}</Banner>}
        <div className="flex flex-col gap-2">
          <Button
            fullWidth
            loading={submitting}
            loadingLabel={t.submitSheet.working}
            onClick={() => void doSubmit('USER')}
          >
            {t.submitSheet.confirm}
          </Button>
          <Button variant="ghost" fullWidth disabled={submitting} onClick={() => setSheet('none')}>
            {t.submitSheet.back}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={sheet === 'leave'}
        onClose={() => setSheet((s) => sheetAfterClose(s, 'leave'))}
        title={t.title}
      >
        <p className="text-ui text-ink-muted">{t.leaveSheet.body}</p>
        <div className="flex flex-col gap-2">
          <Button fullWidth onClick={() => setSheet('none')}>
            {t.leaveSheet.stay}
          </Button>
          <Button variant="secondary" fullWidth onClick={() => router.push('/exams')}>
            {t.leaveSheet.leave}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={needsClaim}
        dismissible={false}
        onClose={() => undefined}
        title={t.deviceSheet.title}
        wide
      >
        <p className="text-ui text-ink-muted">{t.deviceSheet.body}</p>
        {claimFailed && <Banner tone="error">{t.deviceSheet.failed}</Banner>}
        {!online && <Banner tone="offline">{t.deviceSheet.needsNet}</Banner>}
        <div className="flex flex-col gap-2" data-testid="device-sheet">
          <Button
            fullWidth
            loading={claiming}
            loadingLabel={c.common.working}
            disabled={!online}
            onClick={() => void doClaim()}
          >
            {t.deviceSheet.confirm}
          </Button>
          <Button variant="ghost" fullWidth onClick={() => router.push('/exams')}>
            {t.deviceSheet.cancel}
          </Button>
        </div>
      </Dialog>
    </Chrome>
  );
}

/** The exam has its own chrome: no bottom nav, no search, no language toggle (STU-06). */
function Chrome({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh flex-col bg-paper text-ink">{children}</div>;
}

function SyncPill({
  state,
  t,
}: {
  state: 'saved' | 'saving' | 'offline' | 'pending';
  t: ReturnType<typeof useStudent>['c']['student']['exams']['runner'];
}) {
  const map = {
    saved: { Icon: CheckIcon, text: t.saved, cls: 'text-success-text' },
    saving: { Icon: SpinnerIcon, text: t.saving, cls: 'text-ink-muted' },
    offline: {
      Icon: WifiOffIcon,
      text: t.offlinePill,
      cls: 'bg-warning-tint text-warning-text border border-warning-ui',
    },
    pending: {
      Icon: ClockIcon,
      text: t.submitPendingShort,
      cls: 'bg-warning-tint text-warning-text',
    },
  } as const;
  const m = map[state];
  return (
    <span
      role="status"
      data-testid="sync-pill"
      data-state={state}
      className={cn('inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-caption', m.cls)}
    >
      <m.Icon size={14} />
      {m.text}
    </span>
  );
}
