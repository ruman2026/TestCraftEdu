'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { fmt, formatCount } from '@/i18n';
import {
  boardPaperMoreSchema,
  type BoardPaperPageDTO,
  type BoardSection,
  type PaperQuestionItemDTO,
} from '@/dto/public/questions';
import { publicContent } from '@/components/question/public-content';
import { StimulusBlock } from '@/components/question/question-view';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/messages';
import { tabClass } from '@/components/ui/tabs';
import {
  blockRange,
  boardCrumbs,
  boardHref,
  paperBlocks,
  paperCountLine,
  paperHeading,
  printedNumber,
  sectionSlug,
} from '@/lib/board-nav';
import { practiceHref } from '@/dto/student/practice-session';
import { createAndStart, StartSheet } from '@/components/exam/start-exam';
import { SignInSheet } from './sign-in-sheet';
import { recordRecent } from '@/lib/recent-papers';
import { cn } from '@/components/ui/cn';
import { STICKY_ACTIONS } from './sticky-actions';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { Breadcrumbs } from './breadcrumbs';
import { PersonalStatusProvider, type PersonalPreview } from './personal-status';
import { Badges, RevealableQuestion, WhereList } from './revealable-question';
import { useStudent } from './student-context';

// PUB-06 board paper page (PRD C.3, K.7, L.3; DESIGN_SYSTEM §4.4.1–§4.4.4). The ISR HTML carries the first page:
// stems, options and each question's "কোথায় এসেছে", in printed order with printed numbers; passage blocks whole.
// Answers only through each block's "উত্তর দেখো" (reveal API). "আরও দেখাও" fetches the next page from the public
// GET /api/board/… route and re-validates it with the same strict schema before showing it.

interface PaperState {
  page: BoardPaperPageDTO;
  items: PaperQuestionItemDTO[];
  nextCursor: string | null;
  loadingMore: boolean;
  moreFailed: boolean;
  loadMore: () => void;
}

const PaperCtx = createContext<PaperState | null>(null);

function usePaper(): PaperState {
  const v = useContext(PaperCtx);
  if (!v) throw new Error('usePaper() outside BoardPaperProvider');
  return v;
}

export interface BoardPaperPreview {
  loadingMore?: boolean;
  moreFailed?: boolean;
  /** Signed-in status dots, fixed (no network). */
  personal?: PersonalPreview;
}

/**
 * Holds the paper's questions for the page and for the desktop jump list (the shell's side column is a separate
 * subtree), so both grow together after "আরও দেখাও". Sits above StudentShell.
 */
export function BoardPaperProvider({
  page,
  preview,
  children,
}: {
  page: BoardPaperPageDTO;
  preview?: BoardPaperPreview;
  children: ReactNode;
}) {
  const [items, setItems] = useState(page.items);
  const [nextCursor, setNextCursor] = useState(page.nextCursor);
  const [loadingMore, setLoadingMore] = useState(preview?.loadingMore ?? false);
  const [moreFailed, setMoreFailed] = useState(preview?.moreFailed ?? false);
  const api = `/api${boardHref.paper(page.body.slug, page.year, page.subject.slug, page.paper.slug, page.section)}`;

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore || preview) return;
    setLoadingMore(true);
    setMoreFailed(false);
    void (async () => {
      try {
        const res = await fetch(`${api}?cursor=${encodeURIComponent(nextCursor)}`, {
          credentials: 'omit',
        });
        if (!res.ok) throw new Error(String(res.status));
        const more = boardPaperMoreSchema.parse(await res.json());
        setItems((have) => {
          const known = new Set(have.map((i) => `${i.sortKey}:${i.question.publicCode}`));
          return [
            ...have,
            ...more.items.filter((i) => !known.has(`${i.sortKey}:${i.question.publicCode}`)),
          ];
        });
        setNextCursor(more.nextCursor);
      } catch {
        setMoreFailed(true);
      } finally {
        setLoadingMore(false);
      }
    })();
  }, [api, nextCursor, loadingMore, preview]);

  return (
    <PaperCtx.Provider value={{ page, items, nextCursor, loadingMore, moreFailed, loadMore }}>
      {children}
    </PaperCtx.Provider>
  );
}

const anchor = (sortKey: number) => `q-${sortKey}`;

function PaperQuestion({
  item,
  googleAction,
}: {
  item: PaperQuestionItemDTO;
  googleAction?: (formData: FormData) => void | Promise<void>;
}) {
  const { lang, c } = useStudent();
  const b = c.student.board;
  const n = printedNumber(item.questionNumberLabel, lang);
  // The passage (if any) is drawn once above its block, not inside every member.
  const content = {
    ...publicContent({ question: item.question, stimulusSiblings: [] }),
    stimulus: null,
  };
  return (
    <li
      id={anchor(item.sortKey)}
      className="flex scroll-mt-20 flex-col gap-4"
      data-testid="paper-question"
      data-number={item.questionNumberLabel}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-section">
          {/* PUB-06 exit: question number → PUB-07. The public code stays in the URL only. */}
          <Link
            href={STUDENT_ROUTES.question(item.question.publicCode)}
            aria-label={fmt(b.openQuestion, { n })}
            className="inline-flex min-h-12 items-center text-brand hover:underline"
          >
            {fmt(b.questionNo, { n })}
          </Link>
        </h2>
        <Badges appearances={item.appearances} c={c} lang={lang} countOnly />
      </div>
      <RevealableQuestion
        question={item.question}
        content={content}
        appearances={[]}
        googleAction={googleAction}
        revealVariant="secondary"
      />
      {item.appearances.length > 0 && (
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer items-center text-ui text-brand">
            {c.student.question.whereTitle} ({formatCount(item.appearances.length, lang)})
          </summary>
          <WhereList appearances={item.appearances} c={c} lang={lang} />
        </details>
      )}
    </li>
  );
}

/** MCQ / CQ tabs: each is the `[section]` route segment (links, not panel tabs, so `aria-current`). */
function SectionTabs({ page }: { page: BoardPaperPageDTO }) {
  const { lang, c } = useStudent();
  const b = c.student.board;
  const order: BoardSection[] = ['MCQ', 'CQ', 'COMBINED'];
  const tabs = page.sections.some((s) => s.section === page.section)
    ? page.sections
    : [...page.sections, { section: page.section, count: 0 }].sort(
        (x, y) => order.indexOf(x.section) - order.indexOf(y.section),
      );
  if (tabs.length < 2) return null;
  return (
    <nav aria-label={b.sectionsLabel}>
      <ul
        className="flex gap-1 overflow-x-auto border-b border-hairline"
        data-testid="section-tabs"
      >
        {tabs.map((t) => {
          const on = t.section === page.section;
          return (
            <li key={t.section}>
              <Link
                href={boardHref.paper(
                  page.body.slug,
                  page.year,
                  page.subject.slug,
                  page.paper.slug,
                  t.section,
                )}
                aria-current={on ? 'page' : undefined}
                className={tabClass(on)}
              >
                {fmt(b.sectionCount, {
                  section: b.section[t.section],
                  n: formatCount(t.count, lang),
                })}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * "এই পেপার অনুশীলন করো" opens a practice session of this section (P2-S2, STU-02). "পরীক্ষা হিসেবে দাও" (P2-S6a) builds an
 * exam of the paper's MCQs in printed order and opens OV-14; a guest who confirms gets the login sheet. The exam covers
 * the MCQ section only (CQ never appears in exams in Phase 2, PRD D.6), so it is disabled, with the reason, on a paper
 * that has no MCQ section.
 */
function PaperActions({
  googleAction,
}: {
  googleAction?: (formData: FormData) => void | Promise<void>;
}) {
  const { c } = useStudent();
  const { page } = usePaper();
  const b = c.student.board;
  const [sheet, setSheet] = useState<'none' | 'start' | 'login'>('none');
  const practice = practiceHref({
    source: 'paper',
    body: page.body.slug,
    year: page.year,
    subject: page.subject.slug,
    paper: page.paper.slug,
    section: sectionSlug(page.section),
  });
  const mcq = page.sections.find((s) => s.section === 'MCQ')?.count ?? 0;
  return (
    <div className={cn('flex flex-col gap-2', STICKY_ACTIONS)} data-testid="paper-actions">
      <div className="flex flex-wrap gap-2">
        <LinkButton href={practice} variant="primary">
          {b.practice}
        </LinkButton>
        <Button
          variant="secondary"
          disabled={mcq === 0}
          aria-describedby={mcq === 0 ? 'paper-exam-none' : undefined}
          onClick={() => setSheet('start')}
        >
          {b.exam}
        </Button>
      </div>
      {mcq === 0 && (
        <p id="paper-exam-none" className="text-caption text-ink-muted">
          {c.student.exams.boardNoMcq}
        </p>
      )}
      {sheet === 'start' && (
        <StartSheet
          facts={{ count: mcq, minutes: Math.max(10, mcq), negativeMarks: 0 }}
          onClose={() => setSheet('none')}
          begin={async () => {
            const r = await createAndStart({
              kind: 'BOARD_PAPER',
              body: page.body.slug,
              year: page.year,
              subject: page.subject.slug,
              paper: page.paper.slug,
              section: 'mcq',
            });
            if (!r.ok && r.code === 'LOGIN_REQUIRED') setSheet('login');
            return r;
          }}
        />
      )}
      {sheet === 'login' && (
        <SignInSheet
          kind="login-exam"
          c={c}
          next={boardHref.paper(
            page.body.slug,
            page.year,
            page.subject.slug,
            page.paper.slug,
            page.section,
          )}
          onClose={() => setSheet('none')}
          googleAction={googleAction}
        />
      )}
    </div>
  );
}

export function BoardPaperScreen({
  googleAction,
  personalPreview,
}: {
  /** Preview gallery and tests: fixed personal state, no network. */
  personalPreview?: PersonalPreview;
  /** Google sign-in server action for OV-09 / OV-10; absent in the preview gallery. */
  googleAction?: (formData: FormData) => void | Promise<void>;
}) {
  const { lang, c } = useStudent();
  const { page, items, nextCursor, loadingMore, moreFailed, loadMore } = usePaper();
  const b = c.student.board;
  const ctx = {
    body: page.body,
    year: page.year,
    subjectNameBn: page.subject.nameBn,
    paper: page.paper,
  };

  // K.5: remember this paper on the device for the one-tap recent chips (Home, /board).
  useEffect(() => {
    if (page.items.length === 0) return;
    recordRecent({
      body: page.body.slug,
      bodyNameBn: page.body.nameBn,
      year: page.year,
      subject: page.subject.slug,
      subjectNameBn: page.subject.nameBn,
      paper: page.paper.slug,
      paperNameBn: page.paper.nameBn,
      isSingle: page.paper.isSingle,
      section: page.section,
    });
  }, [page]);

  return (
    <PersonalStatusProvider
      codes={items.map((i) => i.question.publicCode)}
      preview={personalPreview}
    >
      <div className="flex flex-col gap-6" data-testid="board-paper">
        <div className="flex flex-col gap-3">
          <Breadcrumbs
            items={boardCrumbs(
              { body: page.body, year: page.year, subject: page.subject, paper: page.paper },
              c.student,
              lang,
            )}
            label={c.student.question.breadcrumb}
          />
          <h1 className="text-title text-ink">{paperHeading(ctx, c.student, lang)}</h1>
          {items.length > 0 && (
            <p className="text-ui text-ink-muted" data-testid="paper-count">
              {paperCountLine(page.availableCount, page.expectedCount, c.student, lang)}
            </p>
          )}
        </div>

        <SectionTabs page={page} />

        {items.length === 0 ? (
          <EmptyState
            message={b.emptySection}
            action={
              <LinkButton href={boardHref.years(page.body.slug)} variant="secondary">
                {b.otherYears}
              </LinkButton>
            }
          />
        ) : (
          <>
            <PaperActions googleAction={googleAction} />
            <ol className="flex flex-col gap-10" data-testid="paper-questions">
              {paperBlocks(items).flatMap((blk) =>
                blk.stimulus
                  ? [
                      <li key={blk.key} className="flex flex-col gap-4" data-testid="paper-passage">
                        <StimulusBlock
                          s={{
                            titleBn: blk.stimulus.titleBn,
                            bodyHtml: blk.stimulus.bodyHtml,
                            range: blockRange(blk.members),
                          }}
                          labels={c.q}
                          lang={lang}
                        />
                        {/* §4.4.2: members joined by a 2 px brand-tint rule so they read as one group */}
                        <ol className="flex flex-col gap-8 border-s-2 border-brand-tint ps-3">
                          {blk.members.map((m) => (
                            <PaperQuestion
                              key={`${m.sortKey}-${m.question.publicCode}`}
                              item={m}
                              googleAction={googleAction}
                            />
                          ))}
                        </ol>
                      </li>,
                    ]
                  : blk.members.map((m) => (
                      <PaperQuestion
                        key={`${m.sortKey}-${m.question.publicCode}`}
                        item={m}
                        googleAction={googleAction}
                      />
                    )),
              )}
            </ol>
          </>
        )}

        {nextCursor && (
          <div className="flex flex-col items-start gap-3" aria-live="polite">
            <Button
              variant="secondary"
              onClick={loadMore}
              loading={loadingMore}
              loadingLabel={c.common.working}
            >
              {b.loadMore}
            </Button>
            {moreFailed && (
              <Banner
                tone="error"
                action={
                  <button
                    type="button"
                    onClick={loadMore}
                    className="shrink-0 text-ui text-brand underline"
                  >
                    {c.common.retry}
                  </button>
                }
              >
                {c.errorTitle}
              </Banner>
            )}
          </div>
        )}
      </div>
    </PersonalStatusProvider>
  );
}

/** Desktop side column (§3.5): sticky question-number jump list of the questions on the page. */
export function BoardPaperJump() {
  const { lang, c } = useStudent();
  const { items } = usePaper();
  if (items.length === 0) return null;
  return (
    <nav
      aria-labelledby="jump-title"
      className="sticky top-20 hidden flex-col gap-2 desktop:flex"
      data-testid="jump-list"
    >
      <h2 id="jump-title" className="text-section text-ink">
        {c.student.board.jumpTitle}
      </h2>
      <ul className="grid grid-cols-5 gap-1">
        {items.map((i) => (
          <li key={`${i.sortKey}-${i.question.publicCode}`}>
            <a
              href={`#${anchor(i.sortKey)}`}
              className="tap flex min-h-12 items-center justify-center rounded-control text-ui text-brand hover:bg-tint"
            >
              {printedNumber(i.questionNumberLabel, lang)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
