'use client';

import { useState } from 'react';
import { fmt } from '@/i18n';
import type { AppearanceDTO, PublicQuestionDTO, VariationDTO } from '@/dto/public/questions';
import type { PracticeCheckDTO } from '@/dto/student/practice-check';
import {
  QuestionBlock,
  optionLetters,
  type QuestionContent,
} from '@/components/question/question-view';
import { Banner } from '@/components/ui/banner';
import { Button, type ButtonVariant } from '@/components/ui/button';
import { CheckCircleIcon, XOctagonIcon } from '@/components/ui/icons';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { checkOutcome, type CheckView } from '@/lib/practice/outcome';
import { useOnline } from '@/lib/use-online';
import type { StudentCopy } from './copy';
import { AiNote, AnswerTabs, InExamNotice } from './revealable-question';
import { PersonalBar } from './personal-status';
import { PlanLimitSheet } from './plan-limit-sheet';
import { SignInSheet } from './sign-in-sheet';
import { useStudent } from './student-context';

// One MCQ in Practice mode (PRD C.4, K.7, K.9; STU-02, PUB-07 "চেক করো"): radio options, "চেক করো", then the
// feedback line and the answer tabs. The key arrives only from POST /api/practice/check, after the server has recorded
// the answer (or counted it against the guest budget); before that the component holds no answer at all.

export interface PracticeQuestionPreview {
  view: CheckView;
  selected?: number | null;
  offline?: boolean;
}

export interface PracticeQuestionProps {
  question: PublicQuestionDTO;
  content: QuestionContent;
  appearances: AppearanceDTO[];
  variations: VariationDTO[];
  /** A result already checked in this session (Previous / Next keep it). */
  initial?: { selected: number; result: PracticeCheckDTO } | undefined;
  onChecked?: (selected: number, result: PracticeCheckDTO) => void;
  /** Where OV-09 sign-in returns (the session or question URL). */
  signInNext: string;
  googleAction?: (formData: FormData) => void | Promise<void>;
  /** One primary action per screen (§4.2). */
  checkVariant?: ButtonVariant;
  preview?: PracticeQuestionPreview;
}

function FeedbackLine({
  result,
  content,
  c,
}: {
  result: PracticeCheckDTO;
  content: QuestionContent;
  c: StudentCopy;
}) {
  const p = c.student.practice;
  const letters = optionLetters(content.language);
  const idx = content.options.findIndex((o) => o.position === result.correctPosition);
  const letter = letters[idx] ?? String(result.correctPosition);
  return result.isCorrect ? (
    <p
      role="status"
      data-testid="feedback-correct"
      className="flex items-center gap-2 text-section text-success-text"
    >
      <CheckCircleIcon size={22} />
      {p.correct}
    </p>
  ) : (
    <p
      role="status"
      data-testid="feedback-wrong"
      className="flex items-center gap-2 text-section text-danger-text"
    >
      <XOctagonIcon size={22} />
      {fmt(p.wrong, { letter })}
    </p>
  );
}

export function PracticeQuestion({
  question: q,
  content,
  appearances,
  variations,
  initial,
  onChecked,
  signInNext,
  googleAction,
  checkVariant = 'primary',
  preview,
}: PracticeQuestionProps) {
  const { lang, c } = useStudent();
  const browserOnline = useOnline();
  const online = preview?.offline ? false : browserOnline;
  const [selected, setSelected] = useState<number | null>(
    preview?.selected ?? initial?.selected ?? null,
  );
  const [view, setView] = useState<CheckView>(
    preview?.view ?? (initial ? { kind: 'checked', data: initial.result } : { kind: 'idle' }),
  );
  const p = c.student.practice;
  const checked = view.kind === 'checked' ? view.data : null;
  const loading = view.kind === 'loading';
  const offlineId = `check-offline-${q.publicCode}`;

  const check = async () => {
    if (preview || selected === null) return;
    const asked = { publicCode: q.publicCode, versionNo: q.versionNo, selectedPosition: selected };
    setView({ kind: 'loading' });
    let next: CheckView;
    try {
      const res = await fetch('/api/practice/check', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(asked),
      });
      next = checkOutcome(res.status, await res.json().catch(() => null), asked);
    } catch {
      next = { kind: 'error' };
    }
    setView(next);
    if (next.kind === 'checked') onChecked?.(selected, next.data);
  };

  const retry = (
    <button
      type="button"
      onClick={() => void check()}
      className="shrink-0 text-ui text-brand underline"
    >
      {c.common.retry}
    </button>
  );

  return (
    <>
      <PersonalBar code={q.publicCode} signInNext={signInNext} googleAction={googleAction} />
      <QuestionBlock
        content={content}
        labels={c.q}
        lang={lang}
        mode="public"
        overlay={checked ? { correctPosition: checked.correctPosition } : undefined}
        choice={{
          name: `choice-${q.publicCode}`,
          groupLabel: c.q.answer,
          selected,
          onSelect: (pos) => {
            setSelected(pos);
            // a failed or stale check keeps the selection; picking again clears the notice
            if (view.kind !== 'idle' && view.kind !== 'checked') setView({ kind: 'idle' });
          },
          disabled: !!checked || loading || view.kind === 'in-exam',
          yourAnswer: p.yourAnswer,
        }}
      />

      <div className="flex flex-col gap-4" aria-live="polite">
        {!checked && view.kind !== 'in-exam' && view.kind !== 'changed' && (
          <div className="flex flex-col gap-2">
            <Button
              variant={checkVariant}
              onClick={() => void check()}
              loading={loading}
              loadingLabel={c.common.working}
              disabled={!online || selected === null}
              aria-describedby={
                !online ? offlineId : selected === null ? `${offlineId}-pick` : undefined
              }
              data-testid="check"
            >
              {p.check}
            </Button>
            {!online ? (
              <p id={offlineId} className="text-caption text-ink-muted">
                {p.needsNet}
              </p>
            ) : (
              selected === null && (
                <p id={`${offlineId}-pick`} className="text-caption text-ink-muted">
                  {p.chooseFirst}
                </p>
              )
            )}
          </div>
        )}
        {loading && (
          <DelayedSkeleton label={c.student.question.loading} delayMs={preview ? 0 : 300}>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </DelayedSkeleton>
        )}
        {checked && (
          <>
            <FeedbackLine result={checked} content={content} c={c} />
            <AnswerTabs
              content={content}
              explanation={checked.explanation}
              optionNotes={checked.optionNotes}
              appearances={appearances}
              variations={variations}
              c={c}
              lang={lang}
              testId="checked"
            />
            {checked.aiAssisted && <AiNote c={c} />}
          </>
        )}
        {view.kind === 'in-exam' && <InExamNotice c={c} />}
        {view.kind === 'changed' && <Banner tone="info">{c.student.question.changed}</Banner>}
        {view.kind === 'rate-limited' && (
          <Banner tone="warning" action={retry}>
            {c.common.rateLimited}
          </Banner>
        )}
        {view.kind === 'error' && (
          <Banner tone="error" action={retry}>
            {c.errorTitle}
          </Banner>
        )}
      </div>

      {view.kind === 'plan-limit' && (
        <PlanLimitSheet
          body={view.body}
          lang={lang}
          c={c}
          onClose={() => setView({ kind: 'idle' })}
        />
      )}
      {view.kind === 'guest-limit' && (
        <SignInSheet
          kind="guest-limit"
          c={c}
          next={signInNext}
          googleAction={googleAction}
          onClose={() => setView({ kind: 'idle' })}
        />
      )}
    </>
  );
}
