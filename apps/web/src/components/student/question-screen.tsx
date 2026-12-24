'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import type { AppearanceDTO, QuestionAsideDTO, QuestionPageDTO } from '@/dto/public/questions';
import { publicContent, revealOverlay } from '@/components/question/public-content';
import {
  ExplanationBody,
  QuestionBlock,
  WhyWrongList,
  type QuestionContent,
} from '@/components/question/question-view';
import { Rich } from '@/components/question/rich';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { ChevronDownIcon, InfoIcon, LockIcon, SpinnerIcon } from '@/components/ui/icons';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import { questionHeading } from '@/lib/question-heading';
import { useOnline } from '@/lib/use-online';
import {
  REVEAL_PARAM,
  parseRevealParam,
  revealOutcome,
  type CqLabel,
  type RevealView,
} from '@/lib/reveal/outcome';
import type { StudentCopy } from './copy';
import { SignInSheet } from './sign-in-sheet';
import { useStudent } from './student-context';

// PUB-07 (P2-S1): the question in Public/SEO mode. The server HTML holds stem, options and "Appeared in" only; the
// answer arrives on tap from the reveal API and lives in this component's state (PRD K.7, DESIGN_SYSTEM §4.4.1).

const num = (label: string, lang: Lang) =>
  /^\d+$/.test(label) ? formatCount(Number(label), lang) : label;

const twoDigits = (n: number, lang: Lang) =>
  new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    minimumIntegerDigits: 2,
    useGrouping: false,
  }).format(n % 100);

/** PUB-06 canonical path (PRD K.7); the board paper page arrives in P2-S1c. */
const paperHref = (a: AppearanceDTO) =>
  `/board/${a.bodySlug}/${a.year}/${a.subjectSlug}/${a.paperSlug}/${a.section.toLowerCase()}`;

/** "ঢাকা ’২৫" per board paper, and "৬ বার বোর্ডে এসেছে" from two appearances up (§4.3; no badge without data). */
function Badges({
  appearances,
  c,
  lang,
}: {
  appearances: AppearanceDTO[];
  c: StudentCopy;
  lang: Lang;
}) {
  const q = c.student.question;
  const seen = new Set<string>();
  const boards = appearances.filter((a) => {
    const k = `${a.bodySlug}:${a.year}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (boards.length === 0) return null;
  const pill = 'rounded-pill bg-tint px-3 py-1 text-caption text-ink-muted';
  return (
    <ul className="flex flex-wrap gap-2">
      {boards.slice(0, 4).map((a) => (
        <li key={`${a.bodySlug}:${a.year}`} className={pill}>
          {fmt(q.boardYear, { body: a.bodyNameBn, yy: twoDigits(a.year, lang) })}
        </li>
      ))}
      {appearances.length >= 2 && (
        <li className={pill}>{fmt(q.boardCount, { n: formatCount(appearances.length, lang) })}</li>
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
            href={paperHref(a)}
            className="flex min-h-12 flex-col justify-center py-2 hover:bg-tint"
          >
            <span className="text-ui text-brand">
              {fmt(q.whereRow, {
                body: a.bodyNameBn,
                year: formatCount(a.year, lang),
                n: num(a.questionNumberLabel, lang),
              })}
            </span>
            <span className="text-caption text-ink-muted">
              {[a.subjectNameBn, a.paperNameBn].filter(Boolean).join(' · ')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SiblingList({ aside, c, lang }: { aside: QuestionAsideDTO; c: StudentCopy; lang: Lang }) {
  const q = c.student.question;
  const own =
    aside.stimulusOrder === null
      ? []
      : [{ publicCode: aside.publicCode, stimulusOrder: aside.stimulusOrder }];
  const all = [...own, ...aside.stimulusSiblings].sort((a, b) => a.stimulusOrder - b.stimulusOrder);
  return (
    <ul className="flex flex-col divide-y divide-hairline">
      {all.map((s) => {
        const label = fmt(q.siblingRow, { n: formatCount(s.stimulusOrder, lang) });
        return (
          <li key={s.publicCode}>
            {s.publicCode === aside.publicCode ? (
              <p aria-current="page" className="flex min-h-12 items-center gap-2 text-ui text-ink">
                {label}
                <span className="text-caption text-ink-subtle">· {q.thisOne}</span>
              </p>
            ) : (
              <Link
                href={`/q/${s.publicCode}`}
                className="flex min-h-12 items-center text-ui text-brand hover:bg-tint"
              >
                {label}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Desktop right column / mobile section below the question: "কোথায় এসেছে" and the rest of the passage (§3.5). */
export function QuestionAsideView({
  aside,
  c,
  lang,
}: {
  aside: QuestionAsideDTO;
  c: StudentCopy;
  lang: Lang;
}) {
  const q = c.student.question;
  if (aside.appearances.length === 0 && aside.stimulusSiblings.length === 0) return null;
  return (
    <div className="flex flex-col gap-6">
      {aside.appearances.length > 0 && (
        <section aria-labelledby="q-where" className="flex flex-col gap-1">
          <h2 id="q-where" className="text-section text-ink">
            {q.whereTitle}
          </h2>
          <WhereList appearances={aside.appearances} c={c} lang={lang} />
        </section>
      )}
      {aside.stimulusSiblings.length > 0 && (
        <section aria-labelledby="q-siblings" className="flex flex-col gap-1">
          <h2 id="q-siblings" className="text-section text-ink">
            {q.siblingsTitle}
          </h2>
          <SiblingList aside={aside} c={c} lang={lang} />
        </section>
      )}
    </div>
  );
}

export function QuestionAside({ aside }: { aside: QuestionAsideDTO }) {
  const { lang, c } = useStudent();
  return <QuestionAsideView aside={aside} c={c} lang={lang} />;
}

function Breadcrumbs({ page, c }: { page: QuestionPageDTO; c: StudentCopy }) {
  const ch = page.chapter;
  if (!ch) return null;
  const items = [
    { href: '/', label: c.student.nav.home },
    { href: `/hsc/${ch.subjectSlug}`, label: ch.subjectNameBn },
    { href: `/hsc/${ch.subjectSlug}/${ch.paperSlug}`, label: ch.paperNameBn },
    { href: `/hsc/${ch.subjectSlug}/${ch.paperSlug}/${ch.chapterSlug}`, label: ch.chapterNameBn },
  ];
  return (
    <nav
      aria-label={c.student.question.breadcrumb}
      className="-mx-4 overflow-x-auto px-4 tablet:mx-0 tablet:px-0"
    >
      <ol className="flex items-center gap-1 text-caption whitespace-nowrap text-ink-muted">
        {items.map((it, i) => (
          <li key={it.href} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true">›</span>}
            <Link
              href={it.href}
              className="inline-flex min-h-12 items-center hover:text-ink hover:underline"
            >
              {it.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** §4.4.1 409 lock notice: inline, replaces the reveal area, no modal. */
function InExamNotice({ c }: { c: StudentCopy }) {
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

function RevealedTabs({
  content,
  view,
  page,
  c,
  lang,
}: {
  content: QuestionContent;
  view: Extract<RevealView, { kind: 'revealed' }>;
  page: QuestionPageDTO;
  c: StudentCopy;
  lang: Lang;
}) {
  const q = c.student.question;
  const r = view.data;
  if (r.type !== 'MCQ') return null;
  const items: TabItem[] = [
    {
      id: 'why',
      title: q.tabWhy,
      panel: <ExplanationBody explanation={r.explanation} labels={c.q} emptyText={q.whySoon} />,
    },
  ];
  if (r.optionNotes.length > 0)
    items.push({
      id: 'others',
      title: q.tabOthers,
      panel: <WhyWrongList content={content} notes={r.optionNotes} labels={c.q} />,
    });
  if (page.appearances.length > 0)
    items.push({
      id: 'where',
      title: q.tabWhere,
      panel: <WhereList appearances={page.appearances} c={c} lang={lang} />,
    });
  return (
    <div data-testid="revealed">
      <Tabs label={q.tabsLabel} items={items} />
    </div>
  );
}

function AiNote({ c }: { c: StudentCopy }) {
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

export interface QuestionScreenProps {
  page: QuestionPageDTO;
  /** Google sign-in server action for OV-09 / OV-10; absent in the preview gallery. */
  googleAction?: (formData: FormData) => void | Promise<void>;
  /** Preview gallery and tests: a fixed state, no network. */
  preview?: QuestionScreenPreview;
}

export function QuestionScreen({ page, googleAction, preview }: QuestionScreenProps) {
  const { lang, c } = useStudent();
  const browserOnline = useOnline();
  const online = preview?.offline ? false : browserOnline;
  const [view, setView] = useState<RevealView>(preview?.view ?? { kind: 'idle' });
  const [open, setOpen] = useState<CqLabel[]>(preview?.cqOpen ?? []);
  /** The CQ part whose button started the current/last request (null = MCQ). */
  const [lastPart, setLastPart] = useState<CqLabel | null>(null);
  const q = page.question;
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
    if (preview) return;
    const url = new URL(window.location.href);
    const want = parseRevealParam(url.searchParams.get(REVEAL_PARAM));
    if (!want) return;
    url.searchParams.delete(REVEAL_PARAM);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    void reveal(want.cq);
  }, [preview, reveal]);

  const content = publicContent(page);
  const revealed = view.kind === 'revealed' ? view : null;
  const overlay = revealed ? revealOverlay(revealed.data) : undefined;
  const loading = view.kind === 'loading';
  const next = `/q/${code}?${REVEAL_PARAM}=${lastPart ?? 'mcq'}`;
  const qc = c.student.question;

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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumbs page={page} c={c} />
        <h1 className="text-title text-ink">{questionHeading(page, qc, lang)}</h1>
        <Badges appearances={page.appearances} c={c} lang={lang} />
      </div>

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
          <div className="flex flex-col gap-2">
            <Button
              onClick={() => void reveal(null)}
              loading={loading}
              loadingLabel={c.common.working}
              disabled={!online}
              aria-describedby={!online ? 'reveal-offline' : undefined}
            >
              {qc.reveal}
            </Button>
            {!online && (
              <p id="reveal-offline" className="text-caption text-ink-muted">
                {qc.needsNet}
              </p>
            )}
          </div>
        )}
        {loading && q.type === 'MCQ' && <LoadingLines c={c} preview={!!preview} />}
        {revealed && (
          <RevealedTabs content={content} view={revealed} page={page} c={c} lang={lang} />
        )}
        {revealed?.data.aiAssisted && <AiNote c={c} />}
        <StatusNotice view={view} c={c} onRetry={() => void reveal(lastPart)} />
      </div>

      {/* Reference for mistake reports and support only; the heading never shows the code. */}
      <p className="text-caption text-ink-subtle" data-testid="question-code">
        {fmt(qc.codeRef, { code })}
      </p>

      {(view.kind === 'guest-limit' || view.kind === 'login-required') && (
        <SignInSheet
          kind={view.kind}
          c={c}
          next={next}
          googleAction={googleAction}
          onClose={() => setView({ kind: 'idle' })}
        />
      )}
    </div>
  );
}
