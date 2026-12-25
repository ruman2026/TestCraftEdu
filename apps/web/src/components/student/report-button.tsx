'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { fmt, formatCount } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Dialog } from '@/components/ui/dialog';
import { AlertTriangleIcon, CheckCircleIcon, FlagIcon } from '@/components/ui/icons';
import {
  REPORT_CATEGORIES,
  REPORT_COMMENT_MAX,
  reportResultSchema,
  reportThrottledSchema,
  type ReportCategoryValue,
} from '@/dto/student/reports';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import { useStudent } from './student-context';

// OV-11 "ভুল জানাও" (PRD C.8, UI inventory OV-11): a trigger and the bottom sheet (480 px dialog on desktop). The sheet
// posts to /api/reports with the question's public code only. Guests can report (throttled server-side); a throttled
// guest is pointed to sign-in. Nothing the student types is kept after the sheet closes.

type Phase = 'form' | 'sending' | 'done' | 'merged';
type Problem = 'pick' | 'failed' | 'notFound' | 'throttleUser' | 'throttleGuest' | null;

export interface ReportPreview {
  open?: boolean;
  phase?: Phase;
  problem?: Problem;
  category?: ReportCategoryValue;
  comment?: string;
  offline?: boolean;
  signedIn?: boolean;
}

export function ReportButton({ code, preview }: { code: string; preview?: ReportPreview }) {
  const { lang, c } = useStudent();
  const s = c.student.reports.sheet;
  // Signed-in state comes back in the API's answer: asking the session endpoint from every question's button would cost
  // one request per question on a board paper.
  const [signedIn, setSignedIn] = useState<boolean | null>(preview?.signedIn ?? null);
  const online = useOnline();
  const offline = preview?.offline === true || !online;
  const [open, setOpen] = useState(preview?.open === true);
  const [phase, setPhase] = useState<Phase>(preview?.phase ?? 'form');
  const [category, setCategory] = useState<ReportCategoryValue | null>(preview?.category ?? null);
  const [comment, setComment] = useState(preview?.comment ?? '');
  const [problem, setProblem] = useState<Problem>(preview?.problem ?? null);
  const legendId = useId();
  const commentId = useId();
  const problemId = useId();

  const reset = () => {
    setPhase('form');
    setCategory(null);
    setComment('');
    setProblem(null);
  };
  const close = () => {
    setOpen(false);
    reset();
  };

  const submit = async () => {
    if (!category) return setProblem('pick');
    setProblem(null);
    setPhase('sending');
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publicCode: code,
          category,
          ...(comment.trim() ? { comment: comment.trim() } : {}),
        }),
      });
      if (res.status === 429) {
        const throttled = reportThrottledSchema.safeParse(await res.json().catch(() => null));
        setPhase('form');
        if (throttled.success) setSignedIn(throttled.data.signedIn);
        return setProblem(
          throttled.success && throttled.data.signedIn ? 'throttleUser' : 'throttleGuest',
        );
      }
      if (res.status === 404) {
        setPhase('form');
        return setProblem('notFound');
      }
      const parsed = reportResultSchema.safeParse(await res.json().catch(() => null));
      if (!res.ok || !parsed.success) {
        setPhase('form');
        return setProblem('failed');
      }
      setSignedIn(parsed.data.signedIn);
      setPhase(parsed.data.merged ? 'merged' : 'done');
    } catch {
      setPhase('form');
      setProblem('failed');
    }
  };

  const labels = c.student.reports.category;
  const finished = phase === 'done' || phase === 'merged';
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="report-button"
        className={cn(buttonClass('ghost'), 'min-h-12 gap-2 px-3')}
      >
        <FlagIcon size={20} />
        <span className="text-ui">{s.trigger}</span>
      </button>
      {open && (
        <Dialog open onClose={close} title={s.title} wide>
          {finished ? (
            <div className="flex flex-col gap-4" data-testid="report-done">
              <p role="status" className="flex items-start gap-2 text-ui text-ink">
                <span className="mt-0.5 shrink-0 text-success-ui">
                  <CheckCircleIcon size={20} />
                </span>
                {phase === 'merged' ? s.merged : s.success}
              </p>
              {signedIn === true && (
                <Link href={STUDENT_ROUTES.reports} className={buttonClass('secondary', true)}>
                  {s.seeReports}
                </Link>
              )}
              <Button variant="primary" fullWidth onClick={close}>
                {s.done}
              </Button>
            </div>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
              noValidate
            >
              <fieldset
                className="flex flex-col"
                aria-describedby={problem === 'pick' ? problemId : undefined}
              >
                <legend id={legendId} className="pb-1 text-ui text-ink-muted">
                  {s.legend}
                </legend>
                <div role="radiogroup" aria-labelledby={legendId} className="flex flex-col">
                  {REPORT_CATEGORIES.map((k) => (
                    <label
                      key={k}
                      className="tap flex min-h-12 cursor-pointer items-center gap-3 border-b border-hairline text-ui text-ink"
                    >
                      <input
                        type="radio"
                        name={`report-category-${legendId}`}
                        value={k}
                        checked={category === k}
                        onChange={() => {
                          setCategory(k);
                          if (problem === 'pick') setProblem(null);
                        }}
                        className="size-5 shrink-0 accent-[var(--color-brand)]"
                      />
                      <span className="min-w-0">{labels[k]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="flex flex-col gap-1">
                <label htmlFor={commentId} className="text-ui text-ink">
                  {s.commentLabel}
                </label>
                <textarea
                  id={commentId}
                  value={comment}
                  maxLength={REPORT_COMMENT_MAX}
                  rows={3}
                  onChange={(e) => setComment(e.target.value)}
                  className="w-full rounded-control border-[1.5px] border-control bg-surface p-3 text-ui text-ink"
                />
                <p className="num self-end text-caption text-ink-subtle">
                  {fmt(s.commentCount, {
                    n: formatCount(comment.length, lang),
                    max: formatCount(REPORT_COMMENT_MAX, lang),
                  })}
                </p>
              </div>

              {problem && (
                <p
                  id={problemId}
                  role="alert"
                  className="flex items-start gap-2 text-ui text-danger-text"
                  data-testid="report-problem"
                >
                  <span className="mt-0.5 shrink-0 text-danger-ui">
                    <AlertTriangleIcon size={20} />
                  </span>
                  <span>
                    {problem === 'pick' && s.pick}
                    {problem === 'failed' && s.failed}
                    {problem === 'notFound' && s.notFound}
                    {problem === 'throttleUser' && s.throttleUser}
                    {problem === 'throttleGuest' && s.throttleGuest}
                  </span>
                </p>
              )}
              {problem === 'throttleGuest' && (
                <Link
                  href={`/login?next=${encodeURIComponent(`/q/${code}`)}`}
                  className={buttonClass('secondary', true)}
                >
                  {s.signIn}
                </Link>
              )}
              {offline && <Banner tone="offline">{s.offline}</Banner>}

              <Button
                type="submit"
                variant="primary"
                fullWidth
                loading={phase === 'sending'}
                loadingLabel={c.common.working}
                disabled={offline}
              >
                {s.submit}
              </Button>
            </form>
          )}
        </Dialog>
      )}
    </>
  );
}
