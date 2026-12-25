'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import { publicContent } from '@/components/question/public-content';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { BookmarkIcon, ChevronDownIcon, RotateCcwIcon, XOctagonIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { PracticeCheckDTO } from '@/dto/student/practice-check';
import type { PracticeHubDTO, PracticeHubSubject } from '@/dto/student/practice-hub';
import {
  practiceHref,
  practiceQuery,
  sourceHref,
  type PracticeHeading,
  type PracticeSource,
} from '@/dto/student/practice-session';
import { cleanTopicName, hscChapterName, hscPaperName } from '@/lib/hsc-nav';
import { newSeed } from '@/lib/practice/order';
import { sessionOutcome, sessionScore, type SessionView } from '@/lib/practice/outcome';
import { useOnline } from '@/lib/use-online';
import type { StudentCopy } from './copy';
import { LIST_CLASS, ListRow } from './list-row';
import { PersonalStatusProvider, type PersonalPreview } from './personal-status';
import { PlanLimitSheet, planLimitText } from './plan-limit-sheet';
import { PracticeQuestion } from './practice-question';
import { RevealableQuestion } from './revealable-question';
import { SignInSheet } from './sign-in-sheet';
import { useStudent } from './student-context';

// STU-01 `/practice` and STU-02 `/practice/session` (PRD B.2 P2-S2, C.2, C.4, K.3; UI_PAGE_INVENTORY STU-01/02).
// Neither screen's server HTML holds an answer: the hub is names and counts, the session is fetched in the browser
// from GET /api/practice/session (public DTOs only) and each answer comes one at a time from the check/reveal APIs.

type GoogleAction = (formData: FormData) => void | Promise<void>;

function countHint(n: number, completion: number | null, c: StudentCopy, lang: Lang): string {
  const p = c.student.practice;
  if (n === 0) return p.noQuestions;
  const count = fmt(c.student.hsc.questionCount, { n: formatCount(n, lang) });
  return completion === null
    ? count
    : `${count} · ${fmt(p.completion, { n: formatCount(completion, lang) })}`;
}

function SubjectSection({ s, c, lang }: { s: PracticeHubSubject; c: StudentCopy; lang: Lang }) {
  return (
    <li>
      <details className="group">
        <summary className="tap flex min-h-16 cursor-pointer list-none items-center gap-4 py-3 hover:bg-tint [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-ui text-ink">{s.nameBn}</span>
            <span className="text-caption text-ink-muted">
              {countHint(s.questionCount, s.completion, c, lang)}
            </span>
          </span>
          <ChevronDownIcon
            size={20}
            className="shrink-0 text-ink-subtle transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="flex flex-col gap-4 pb-4">
          {s.papers.map((p) => {
            const name = hscPaperName(s, p, c.student);
            return (
              <section
                key={p.slug}
                aria-label={fmt(c.student.practice.chaptersOf, { paper: name })}
              >
                {!p.isSingle && <h3 className="pt-2 text-caption text-ink-muted">{name}</h3>}
                <ul className="flex flex-col divide-y divide-hairline">
                  {p.chapters.map((ch) => (
                    <ListRow
                      key={ch.slug}
                      href={
                        ch.questionCount > 0
                          ? practiceHref({
                              source: 'chapter',
                              subject: s.slug,
                              paper: p.slug,
                              chapter: ch.slug,
                            })
                          : null
                      }
                      title={hscChapterName(ch, c.student, lang)}
                      hint={countHint(ch.questionCount, ch.completion, c, lang)}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </details>
    </li>
  );
}

/** STU-01: quick-start rows, then subject → chapter. Guests tapping Mistakes/Bookmarks get OV-10. */
export function PracticeHubScreen({
  data,
  googleAction,
  previewSheet = false,
}: {
  data: PracticeHubDTO;
  googleAction?: GoogleAction;
  /** Preview gallery: OV-10 open. */
  previewSheet?: boolean;
}) {
  const { lang, c } = useStudent();
  const p = c.student.practice;
  const [sheet, setSheet] = useState(previewSheet);
  const quick = [
    { key: 'mistakes', label: p.mistakes, Icon: XOctagonIcon },
    { key: 'bookmarks', label: p.bookmarks, Icon: BookmarkIcon },
  ] as const;
  return (
    <div className="flex flex-col gap-6" data-testid="practice-hub">
      <div className="flex flex-col gap-2">
        <h1 className="text-title text-ink">{p.sessionTitle}</h1>
        <p className="text-ui text-ink-muted">{p.hubDescription}</p>
      </div>

      <section aria-labelledby="practice-quick" className="flex flex-col gap-2">
        <h2 id="practice-quick" className="text-section text-ink">
          {p.quickTitle}
        </h2>
        <ul className={LIST_CLASS}>
          {quick.map(({ key, label, Icon }) =>
            data.signedIn ? (
              <ListRow key={key} href={practiceHref({ source: key })} Icon={Icon} title={label} />
            ) : (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => setSheet(true)}
                  data-testid={`quick-${key}`}
                  className="tap flex min-h-16 w-full items-center gap-4 py-3 text-left hover:bg-tint"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-brand-tint text-brand">
                    <Icon size={22} />
                  </span>
                  <span className="text-ui text-ink">{label}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      </section>

      <section aria-labelledby="practice-subjects" className="flex flex-col gap-2">
        <h2 id="practice-subjects" className="text-section text-ink">
          {p.chooseSubject}
        </h2>
        {data.subjects.length === 0 ? (
          <EmptyState message={p.noSubjects} />
        ) : (
          <ul className={LIST_CLASS} data-testid="practice-subjects">
            {data.subjects.map((s) => (
              <SubjectSection key={s.slug} s={s} c={c} lang={lang} />
            ))}
          </ul>
        )}
      </section>

      {sheet && (
        <SignInSheet
          kind="login-practice"
          c={c}
          next="/practice"
          googleAction={googleAction}
          onClose={() => setSheet(false)}
        />
      )}
    </div>
  );
}

/** "পদার্থবিজ্ঞান ১ম পত্র · অধ্যায় ৩" or "ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র". */
export function practiceTitle(h: PracticeHeading, c: StudentCopy, lang: Lang): string {
  const q = c.student.question;
  if (h.kind === 'mistakes' || h.kind === 'bookmarks') {
    const t = c.student.personal[h.kind].practiceTitle;
    return h.subject ? `${t} · ${h.subject.nameBn}` : t;
  }
  const paper = hscPaperName(h.subject, h.paper, c.student);
  if (h.kind === 'chapter')
    return fmt(q.titleChapter, {
      paper,
      chapter: h.topic
        ? `${h.chapter.nameBn} · ${cleanTopicName(h.topic.nameBn)}`
        : h.chapter.nameBn,
    });
  return fmt(q.titleBoard, {
    board: h.body.isAllBoards ? h.body.nameBn : fmt(q.boardName, { body: h.body.nameBn }),
    year: formatCount(h.year, lang),
    paper,
  });
}

function referenceId(): string {
  return Math.random().toString(36).slice(2, 10);
}

interface Checked {
  selected: number;
  result: PracticeCheckDTO;
}

export interface PracticeSessionPreview {
  view: SessionView;
  index?: number;
  finished?: boolean;
  results?: Record<string, Checked>;
  /** Signed-in bookmark state, fixed (no network). */
  personal?: PersonalPreview;
}

/** STU-02: one question at a time, explicit Previous / Next, an end summary. */
export function PracticeSessionScreen({
  source,
  seed: seedIn,
  signedIn,
  guestQuestionsPerDay,
  googleAction,
  preview,
}: {
  source: PracticeSource;
  seed: string | null;
  signedIn: boolean;
  guestQuestionsPerDay: number;
  googleAction?: GoogleAction;
  preview?: PracticeSessionPreview;
}) {
  const { lang, c } = useStudent();
  const p = c.student.practice;
  const online = useOnline();
  const [seed, setSeed] = useState<string | null>(seedIn);
  /** The seed the next load asks for (a ref, so a seed learned from the server does not trigger a reload). */
  const seedRef = useRef<string | null>(seedIn);
  const [view, setView] = useState<SessionView>(preview?.view ?? { kind: 'loading' });
  const [index, setIndex] = useState(preview?.index ?? 0);
  const [finished, setFinished] = useState(preview?.finished ?? false);
  const [results, setResults] = useState<Map<string, Checked>>(
    () => new Map(Object.entries(preview?.results ?? {})),
  );
  const [sheet, setSheet] = useState(
    preview?.view.kind === 'guest-limit' || preview?.view.kind === 'login-required',
  );
  const [attempt, setAttempt] = useState(0);
  /** OV-12 is open on arrival; closing it leaves the explanatory message and the link to the plans. */
  const [planSheet, setPlanSheet] = useState(true);

  const load = useCallback(async () => {
    if (preview) return;
    setView({ kind: 'loading' });
    const ref = referenceId();
    let next: SessionView;
    try {
      const res = await fetch(`/api/practice/session?${practiceQuery(source, seedRef.current)}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      next = sessionOutcome(res.status, await res.json().catch(() => null), ref);
    } catch {
      next = { kind: 'error', referenceId: ref };
    }
    setView(next);
    if (next.kind === 'guest-limit' || next.kind === 'login-required') setSheet(true);
    if ((next.kind === 'ready' || next.kind === 'empty') && next.data.seed !== seedRef.current) {
      // keep the order across a refresh: the URL names this exact session
      seedRef.current = next.data.seed;
      setSeed(next.data.seed);
      window.history.replaceState(null, '', practiceHref(source, next.data.seed));
    }
  }, [source, preview, attempt]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = view.kind === 'ready' ? view.data.items : [];
  const item = items[Math.min(index, Math.max(items.length - 1, 0))];
  const here = practiceHref(source, seed);
  const score = useMemo(
    () => sessionScore(new Map([...results].map(([k, v]) => [k, v.result]))),
    [results],
  );

  const restart = () => {
    const s = newSeed();
    seedRef.current = s;
    setSeed(s);
    setIndex(0);
    setFinished(false);
    setResults(new Map());
    window.history.replaceState(null, '', practiceHref(source, s));
    setAttempt((a) => a + 1);
  };

  const back = (
    <LinkButton href={sourceHref(source)} variant="secondary">
      {p.backToSource}
    </LinkButton>
  );
  const retry = (
    <Button variant="secondary" onClick={() => void load()}>
      {c.common.retry}
    </Button>
  );
  const heading =
    view.kind === 'ready' || view.kind === 'empty'
      ? practiceTitle(view.data.heading, c, lang)
      : null;

  return (
    <PersonalStatusProvider
      codes={items.map((i) => i.question.publicCode)}
      preview={preview?.personal}
    >
      <div className="flex flex-col gap-6" data-testid="practice-session">
        <div className="flex flex-col gap-2">
          <h1 className="text-title text-ink">{heading ?? p.sessionTitle}</h1>
          {!signedIn && view.kind === 'ready' && (
            <p className="text-caption text-ink-muted">
              {fmt(p.guestNote, { n: formatCount(guestQuestionsPerDay, lang) })}
            </p>
          )}
        </div>

        {!online && view.kind !== 'ready' && <Banner tone="offline">{p.needsNet}</Banner>}

        {view.kind === 'loading' && (
          <DelayedSkeleton label={p.loading} delayMs={preview ? 0 : 300}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-6 w-1/3" />
              <Skeleton className="h-24 w-full" />
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </DelayedSkeleton>
        )}

        {view.kind === 'empty' && <EmptyState message={p.empty} action={back} />}
        {view.kind === 'not-found' && <EmptyState message={p.empty} action={back} />}
        {view.kind === 'rate-limited' && (
          <Banner tone="warning" action={retry}>
            {c.common.rateLimited}
          </Banner>
        )}
        {view.kind === 'error' && (
          <ErrorState
            message={c.errorTitle}
            referenceLabel={p.reference}
            referenceId={view.referenceId}
            action={retry}
          />
        )}
        {view.kind === 'login-required' && (
          <EmptyState
            message={c.student.personal.practiceLogin}
            action={
              <Button variant="primary" onClick={() => setSheet(true)}>
                {c.student.sheet.google}
              </Button>
            }
          />
        )}
        {view.kind === 'plan-limit' && (
          <>
            <EmptyState
              message={planLimitText(view.body, lang, c).body}
              action={
                <div className="flex flex-col gap-2">
                  <LinkButton href="/pricing">{c.student.plans.limit.ctaPricing}</LinkButton>
                  <LinkButton href="/me/mistakes" variant="secondary">
                    {c.student.personal.mistakes.title}
                  </LinkButton>
                </div>
              }
            />
            {planSheet && (
              <PlanLimitSheet
                body={view.body}
                lang={lang}
                c={c}
                onClose={() => setPlanSheet(false)}
              />
            )}
          </>
        )}
        {view.kind === 'guest-limit' && (
          <EmptyState
            message={p.guestUsed}
            action={
              <Button variant="primary" onClick={() => setSheet(true)}>
                {c.student.sheet.google}
              </Button>
            }
          />
        )}

        {view.kind === 'ready' && finished && (
          <section
            aria-labelledby="practice-summary"
            className="flex flex-col gap-4"
            data-testid="practice-summary"
          >
            <h2 id="practice-summary" className="text-section text-ink">
              {p.summaryTitle}
            </h2>
            <p className="text-title text-ink">
              {fmt(p.summary, {
                total: formatCount(score.checked, lang),
                n: formatCount(score.correct, lang),
              })}
            </p>
            <div className="flex flex-col gap-2 tablet:flex-row">
              <Button variant="primary" onClick={restart}>
                <RotateCcwIcon size={18} />
                {p.restart}
              </Button>
              {back}
            </div>
          </section>
        )}

        {view.kind === 'ready' && !finished && item && (
          <>
            <p className="text-ui text-ink-muted" data-testid="practice-progress">
              <span aria-hidden="true" className="num">
                {fmt(p.progress, {
                  i: formatCount(index + 1, lang),
                  n: formatCount(items.length, lang),
                })}
              </span>
              <span className="sr-only">
                {fmt(p.progressLabel, {
                  i: formatCount(index + 1, lang),
                  n: formatCount(items.length, lang),
                })}
              </span>
            </p>
            <div className="flex flex-col gap-6" key={item.question.publicCode}>
              {item.question.type === 'MCQ' ? (
                <PracticeQuestion
                  question={item.question}
                  content={publicContent({ question: item.question, stimulusSiblings: [] })}
                  appearances={item.appearances}
                  variations={item.variations}
                  initial={results.get(item.question.publicCode)}
                  onChecked={(selected, result) =>
                    setResults((m) =>
                      new Map(m).set(item.question.publicCode, { selected, result }),
                    )
                  }
                  signInNext={here}
                  googleAction={googleAction}
                />
              ) : (
                <RevealableQuestion
                  question={item.question}
                  content={publicContent({ question: item.question, stimulusSiblings: [] })}
                  appearances={item.appearances}
                  variations={item.variations}
                  googleAction={googleAction}
                  revealVariant="secondary"
                  signInNext={here}
                />
              )}
            </div>
            <nav aria-label={p.sessionTitle} className="flex gap-2 border-t border-hairline pt-4">
              <Button
                variant="secondary"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                disabled={index === 0}
                data-testid="practice-previous"
              >
                {p.previous}
              </Button>
              <div className="flex-1" />
              {index < items.length - 1 ? (
                <Button
                  variant={results.has(item.question.publicCode) ? 'primary' : 'secondary'}
                  onClick={() => setIndex((i) => Math.min(items.length - 1, i + 1))}
                  data-testid="practice-next"
                >
                  {p.next}
                </Button>
              ) : (
                <Button
                  variant={results.has(item.question.publicCode) ? 'primary' : 'secondary'}
                  onClick={() => setFinished(true)}
                  data-testid="practice-finish"
                >
                  {p.finish}
                </Button>
              )}
            </nav>
          </>
        )}

        {view.kind !== 'ready' &&
          view.kind !== 'loading' &&
          view.kind !== 'guest-limit' &&
          view.kind !== 'plan-limit' &&
          view.kind !== 'login-required' && (
            <p className="text-caption text-ink-subtle">
              <Link href="/practice" className="text-brand underline">
                {p.sessionTitle}
              </Link>
            </p>
          )}

        {sheet && (
          <SignInSheet
            kind={view.kind === 'login-required' ? 'login-practice' : 'guest-limit'}
            c={c}
            next={here}
            googleAction={googleAction}
            onClose={() => setSheet(false)}
          />
        )}
      </div>
    </PersonalStatusProvider>
  );
}
