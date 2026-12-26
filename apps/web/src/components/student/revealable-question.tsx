'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import {
  SINGLE_PAPER_SLUG,
  type AppearanceDTO,
  type PublicQuestionDTO,
  type VariationDTO,
} from '@/dto/public/questions';
import { revealOverlay } from '@/components/question/public-content';
import {
  ExplanationBody,
  QuestionBlock,
  WhyWrongList,
  type ExplanationContent,
  type QuestionContent,
} from '@/components/question/question-view';
import { Rich } from '@/components/question/rich';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton, buttonClass, type ButtonVariant } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { ChevronDownIcon, InfoIcon, LockIcon, SpinnerIcon } from '@/components/ui/icons';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import { boardHref, printedNumber } from '@/lib/board-nav';
import { useOnline } from '@/lib/use-online';
import {
  REVEAL_PARAM,
  parseRevealParam,
  revealOutcome,
  type CqLabel,
  type RevealView,
} from '@/lib/reveal/outcome';
import type { StudentCopy } from './copy';
import { PersonalBar } from './personal-status';
import { PlanLimitSheet } from './plan-limit-sheet';
import { SignInSheet } from './sign-in-sheet';
import { useStudent } from './student-context';
import { VariationsList } from './variations';

// One question in Public/SEO mode with its own "উত্তর দেখো" (PRD K.7, DESIGN_SYSTEM §4.4.1, §4.4.4), shared by PUB-07
// `/q/[publicCode]` and every block of PUB-06 board paper pages. The server HTML holds stem, options and "Appeared
// in" only; the answer arrives on tap from POST /api/questions/[publicCode]/reveal and lives in this component's
// state. A sign-in sheet (OV-09 / OV-10) opens only from the block the student tapped, so a page never shows two.

const twoDigits = (n: number, lang: Lang) =>
  new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    minimumIntegerDigits: 2,
    useGrouping: false,
  }).format(n % 100);

/** PUB-06 canonical path of an appearance (PRD K.7). */
export const appearanceHref = (a: AppearanceDTO) =>
  boardHref.paper(a.bodySlug, a.year, a.subjectSlug, a.paperSlug, a.section);

const PILL = 'rounded-pill bg-tint px-3 py-1 text-caption text-ink-muted';

/**
 * "ঢাকা ’২৫" per board paper, and "৬ বার বোর্ডে এসেছে" from two appearances up (§4.3; no badge without data).
 * `countOnly`: the paper page, where the board and year are the page itself.
 */
export function Badges({
  appearances,
  c,
  lang,
  countOnly = false,
}: {
  appearances: AppearanceDTO[];
  c: StudentCopy;
  lang: Lang;
  countOnly?: boolean;
}) {
  const q = c.student.question;
  const seen = new Set<string>();
  const boards = countOnly
    ? []
    : appearances.filter((a) => {
        const k = `${a.bodySlug}:${a.year}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  const count = appearances.length >= 2;
  if (boards.length === 0 && !count) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {boards.slice(0, 4).map((a) => (
        <li key={`${a.bodySlug}:${a.year}`} className={PILL}>
          {fmt(q.boardYear, { body: a.bodyNameBn, yy: twoDigits(a.year, lang) })}
        </li>
      ))}
      {count && (
        <li className={PILL}>{fmt(q.boardCount, { n: formatCount(appearances.length, lang) })}</li>
      )}
    </ul>
  );
}

export function WhereList({
  appearances,
  c,
  lang,
}: {
  appearances: AppearanceDTO[];
  c: StudentCopy;
  lang: Lang;
}) {
  const q = c.student.question;
  return (
    <ul className="flex flex-col divide-y divide-hairline" data-testid="appeared-in">
      {appearances.map((a, i) => (
        <li key={`${a.bodySlug}-${a.year}-${a.section}-${a.questionNumberLabel}-${i}`}>
          <Link
            href={appearanceHref(a)}
            className="flex min-h-12 flex-col justify-center py-2 hover:bg-tint"
          >
            <span className="text-ui text-brand">
              {fmt(q.whereRow, {
                body: a.bodyNameBn,
                year: formatCount(a.year, lang),
                n: printedNumber(a.questionNumberLabel, lang),
              })}
            </span>
            <span className="text-caption text-ink-muted">
              {/* a one-paper subject is just its name, never "একক পত্র" */}
              {[a.subjectNameBn, a.paperSlug === SINGLE_PAPER_SLUG ? null : a.paperNameBn]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** §4.4.1 409 lock notice: inline, replaces the reveal area, no modal. */
export function InExamNotice({ c }: { c: StudentCopy }) {
  const q = c.student.question;
  return (
    <div
      role="status"
      className="flex flex-col items-start gap-3 rounded-control bg-tint px-4 py-3"
      data-testid="in-exam"
    >
      <p className="flex items-start gap-3 text-ui text-ink">
        <LockIcon size={20} className="mt-0.5 shrink-0 text-ink-muted" />
        {q.inExam}
      </p>
      <LinkButton href="/exams" variant="ghost">
        {q.backToExam}
      </LinkButton>
    </div>
  );
}

/**
 * The tabs under an answered MCQ (§4.4.1, PRD C.4): ব্যাখ্যা, অন্যগুলো কেন ভুল, কোথায় এসেছে and ভ্যারিয়েশন. Shared
 * by the reveal (browse) and the practice check; a tab without data is not shown.
 */
export function AnswerTabs({
  content,
  explanation,
  optionNotes,
  appearances,
  variations,
  c,
  lang,
  testId,
}: {
  content: QuestionContent;
  explanation: ExplanationContent | null;
  optionNotes: Array<{ position: number; noteHtml: string }>;
  appearances: AppearanceDTO[];
  variations: VariationDTO[];
  c: StudentCopy;
  lang: Lang;
  testId: string;
}) {
  const q = c.student.question;
  const items: TabItem[] = [
    {
      id: 'why',
      title: q.tabWhy,
      panel: <ExplanationBody explanation={explanation} labels={c.q} emptyText={q.whySoon} />,
    },
  ];
  if (optionNotes.length > 0)
    items.push({
      id: 'others',
      title: q.tabOthers,
      panel: <WhyWrongList content={content} notes={optionNotes} labels={c.q} />,
    });
  if (appearances.length > 0)
    items.push({
      id: 'where',
      title: q.tabWhere,
      panel: <WhereList appearances={appearances} c={c} lang={lang} />,
    });
  if (variations.length > 0)
    items.push({
      id: 'variations',
      title: c.student.practice.tabVariations,
      panel: <VariationsList variations={variations} c={c} />,
    });
  return (
    <div data-testid={testId}>
      <Tabs label={q.tabsLabel} items={items} />
    </div>
  );
}

function RevealedTabs({
  content,
  view,
  appearances,
  variations,
  c,
  lang,
}: {
  content: QuestionContent;
  view: Extract<RevealView, { kind: 'revealed' }>;
  appearances: AppearanceDTO[];
  variations: VariationDTO[];
  c: StudentCopy;
  lang: Lang;
}) {
  const r = view.data;
  if (r.type !== 'MCQ') return null;
  return (
    <AnswerTabs
      content={content}
      explanation={r.explanation}
      optionNotes={r.optionNotes}
      appearances={appearances}
      variations={variations}
      c={c}
      lang={lang}
      testId="revealed"
    />
  );
}

export function AiNote({ c }: { c: StudentCopy }) {
  return (
    <p className="flex items-start gap-2 text-caption text-ink-subtle" data-testid="ai-note">
      <InfoIcon size={16} className="mt-0.75 shrink-0" />
      {c.student.question.aiNote}
    </p>
  );
}

/** Notices shared by MCQ and CQ (anything but idle, loading, revealed and the two sheets). */
function StatusNotice({
  view,
  c,
  onRetry,
}: {
  view: RevealView;
  c: StudentCopy;
  onRetry: () => void;
}) {
  const retry = (
    <button type="button" onClick={onRetry} className="shrink-0 text-ui text-brand underline">
      {c.common.retry}
    </button>
  );
  switch (view.kind) {
    case 'in-exam':
      return <InExamNotice c={c} />;
    case 'rate-limited':
      return (
        <Banner tone="warning" action={retry}>
          {c.common.rateLimited}
        </Banner>
      );
    case 'changed':
      return <Banner tone="info">{c.student.question.changed}</Banner>;
    case 'error':
      return (
        <Banner tone="error" action={retry}>
          {c.errorTitle}
        </Banner>
      );
    default:
      return null;
  }
}

function LoadingLines({ c, preview }: { c: StudentCopy; preview: boolean }) {
  return (
    <DelayedSkeleton label={c.student.question.loading} delayMs={preview ? 0 : 300}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </DelayedSkeleton>
  );
}

export interface QuestionScreenPreview {
  view: RevealView;
  /** CQ parts shown open (revealed state). */
  cqOpen?: CqLabel[];
  /** Show the offline state regardless of the browser. */
  offline?: boolean;
}

export interface RevealableQuestionProps {
  question: PublicQuestionDTO;
  /** What the renderer draws (a passage member on a paper page has its passage drawn once, above the group). */
  content: QuestionContent;
  /** The revealed "কোথায় এসেছে" tab; empty = no tab. */
  appearances: AppearanceDTO[];
  /** Google sign-in server action for OV-09 / OV-10; absent in the preview gallery. */
  googleAction?: (formData: FormData) => void | Promise<void>;
  /** Preview gallery and tests: a fixed state, no network. */
  preview?: QuestionScreenPreview;
  /** PUB-07 only: finish `?reveal=` after sign-in. A paper page sends sign-in back to the question page instead. */
  resumeFromUrl?: boolean;
  /** One primary action per screen (§4.2): primary on the question page, secondary on a paper page. */
  revealVariant?: ButtonVariant;
  /** The revealed "ভ্যারিয়েশন" tab (PRD C.4); empty = no tab. */
  variations?: VariationDTO[];
  /** Where OV-09 / OV-10 sign-in returns; default: the question page, which finishes the reveal. */
  signInNext?: string;
}

/** The block, its reveal button and what follows a reveal. Returns siblings, so the parent's gap spaces them. */
export function RevealableQuestion({
  question: q,
  content,
  appearances,
  googleAction,
  preview,
  resumeFromUrl = false,
  revealVariant = 'primary',
  variations = [],
  signInNext,
}: RevealableQuestionProps) {
  const { lang, c } = useStudent();
  const browserOnline = useOnline();
  const online = preview?.offline ? false : browserOnline;
  const [view, setView] = useState<RevealView>(preview?.view ?? { kind: 'idle' });
  const [open, setOpen] = useState<CqLabel[]>(preview?.cqOpen ?? []);
  /** The CQ part whose button started the current/last request (null = MCQ). */
  const [lastPart, setLastPart] = useState<CqLabel | null>(null);
  const code = q.publicCode;

  const reveal = useCallback(
    async (part: CqLabel | null) => {
      if (preview) return;
      setLastPart(part);
      setView({ kind: 'loading' });
      let next: RevealView;
      try {
        const res = await fetch(`/api/questions/${code}/reveal`, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const body: unknown = await res.json().catch(() => null);
        next = revealOutcome(res.status, body, q);
      } catch {
        next = { kind: 'error' };
      }
      setView(next);
      if (next.kind === 'revealed' && part) setOpen((o) => (o.includes(part) ? o : [...o, part]));
    },
    [code, q, preview],
  );

  // Back from sign-in (OV-09 / OV-10): `?reveal=mcq|KA…` finishes the action the student started, once.
  useEffect(() => {
    if (preview || !resumeFromUrl) return;
    const url = new URL(window.location.href);
    const want = parseRevealParam(url.searchParams.get(REVEAL_PARAM));
    if (!want) return;
    url.searchParams.delete(REVEAL_PARAM);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    void reveal(want.cq);
  }, [preview, resumeFromUrl, reveal]);

  const revealed = view.kind === 'revealed' ? view : null;
  const overlay = revealed ? revealOverlay(revealed.data) : undefined;
  const loading = view.kind === 'loading';
  // Sign-in always comes back to the question page, which finishes the reveal there.
  const next = signInNext ?? `/q/${code}?${REVEAL_PARAM}=${lastPart ?? 'mcq'}`;
  const qc = c.student.question;
  const offlineId = `reveal-offline-${code}`;

  const tapPart = (part: CqLabel) => {
    if (revealed) {
      setOpen((o) => (o.includes(part) ? o.filter((p) => p !== part) : [...o, part]));
      return;
    }
    void reveal(part);
  };

  const cqSlot = (label: CqLabel) => {
    const answer = overlay?.cqAnswers?.[label];
    if (revealed && !answer) return null; // no written answer for this part: no empty disclosure
    const isOpen = !!answer && open.includes(label);
    const busy = loading && lastPart === label;
    return (
      <div className="flex flex-col gap-2 ps-11">
        <button
          type="button"
          aria-expanded={isOpen}
          disabled={(!online && !revealed) || loading}
          onClick={() => tapPart(label)}
          className={cn(buttonClass('ghost'), 'self-start px-3')}
        >
          {busy ? (
            <SpinnerIcon size={16} />
          ) : (
            <ChevronDownIcon size={16} className={cn(isOpen && 'rotate-180')} />
          )}
          {isOpen ? c.q.answer : qc.reveal}
        </button>
        {isOpen && answer && <Rich html={answer} labels={c.q} />}
      </div>
    );
  };

  return (
    <>
      <PersonalBar
        code={code}
        signInNext={signInNext ?? `/q/${code}`}
        googleAction={googleAction}
      />
      <QuestionBlock
        content={content}
        labels={c.q}
        lang={lang}
        overlay={overlay}
        mode="public"
        cqSlot={q.type === 'CQ' ? cqSlot : undefined}
      />

      <div className="flex flex-col gap-4" aria-live="polite">
        {q.type === 'MCQ' && !revealed && view.kind !== 'in-exam' && (
          <div className={cn('flex flex-col gap-2', revealVariant !== 'primary' && 'items-start')}>
            <Button
              variant={revealVariant}
              onClick={() => void reveal(null)}
              loading={loading}
              loadingLabel={c.common.working}
              disabled={!online}
              aria-describedby={!online ? offlineId : undefined}
            >
              {qc.reveal}
            </Button>
            {!online && (
              <p id={offlineId} className="text-caption text-ink-muted">
                {qc.needsNet}
              </p>
            )}
          </div>
        )}
        {loading && q.type === 'MCQ' && <LoadingLines c={c} preview={!!preview} />}
        {revealed && (
          <RevealedTabs
            content={content}
            view={revealed}
            appearances={appearances}
            variations={variations}
            c={c}
            lang={lang}
          />
        )}
        {revealed?.data.aiAssisted && <AiNote c={c} />}
        <StatusNotice view={view} c={c} onRetry={() => void reveal(lastPart)} />
      </div>

      {view.kind === 'plan-limit' && (
        <PlanLimitSheet
          body={view.body}
          lang={lang}
          c={c}
          onClose={() => setView({ kind: 'idle' })}
        />
      )}
      {(view.kind === 'guest-limit' || view.kind === 'login-required') && (
        <SignInSheet
          kind={view.kind}
          c={c}
          next={next}
          googleAction={googleAction}
          onClose={() => setView({ kind: 'idle' })}
        />
      )}
    </>
  );
}
