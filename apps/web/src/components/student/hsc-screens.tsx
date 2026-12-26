'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { fmt, formatCount } from '@/i18n';
import {
  chapterQuestionPageSchema,
  type LockedDTO,
  type HscChapterListDTO,
  type HscChapterPageDTO,
  type HscPaperListDTO,
  type HscSubjectListDTO,
  type PublicQuestionDTO,
} from '@/dto/public/questions';
import { Rich } from '@/components/question/rich';
import { StimulusBlock, richLabels } from '@/components/question/question-view';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/messages';
import type { Crumb } from '@/lib/board-nav';
import {
  cleanTopicName,
  hscChapterName,
  hscCrumbs,
  hscHref,
  hscPaperName,
  numberedTopicName,
} from '@/lib/hsc-nav';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useSignedIn } from '@/lib/use-signed-in';
import { BoardChip, chipListClass } from './board-chips';
import { Breadcrumbs } from './breadcrumbs';
import { LIST_CLASS, ListRow } from './list-row';
import { PersonalStatusProvider, StatusDot, type PersonalPreview } from './personal-status';
import { useStudent } from './student-context';
import { STICKY_ACTIONS } from './sticky-actions';
import { cn } from '@/components/ui/cn';
import { practiceHref } from '@/dto/student/practice-session';
import { SlidersIcon } from '@/components/ui/icons';
import { SearchFiltersSheet } from './search-filters';
import { UnlockCard } from './unlock-card';

// HSC chapter flow (PRD C.2, K.5, K.7; UI_PAGE_INVENTORY PUB-08…PUB-12): subject → paper → chapter → topic. Names,
// slugs, published-question counts and, on chapter/topic pages, the first 10 stems (no options, no answers): each
// stem links to its question page, where the answer is one tap away through the reveal API. A node with zero
// questions is listed with an honest empty line, never hidden (C.2).

function Header({ crumbs, title, sub }: { crumbs: Crumb[]; title: string; sub?: string }) {
  const { c } = useStudent();
  return (
    <div className="flex flex-col gap-3">
      <Breadcrumbs items={crumbs} label={c.student.question.breadcrumb} />
      <h1 className="text-title text-ink">{title}</h1>
      {sub && <p className="text-ui text-ink-muted">{sub}</p>}
    </div>
  );
}

function useCount() {
  const { lang, c } = useStudent();
  return (n: number) =>
    n > 0 ? fmt(c.student.hsc.questionCount, { n: formatCount(n, lang) }) : c.student.hsc.notAdded;
}

/** PUB-08 `/hsc`: the HSC subjects with published-question counts. */
export function HscSubjectsScreen({ data }: { data: HscSubjectListDTO }) {
  const { lang, c } = useStudent();
  const count = useCount();
  return (
    <div className="flex flex-col gap-6" data-testid="hsc-subjects">
      <Header
        crumbs={hscCrumbs({}, c.student)}
        title={c.student.hsc.title}
        sub={c.student.hsc.chooseSubject}
      />
      <ul className={LIST_CLASS}>
        {data.items.map((s) => (
          <ListRow
            key={s.slug}
            href={hscHref.papers(s.slug)}
            title={lang === 'bn' ? s.nameBn : s.nameEn}
            hint={count(s.questionCount)}
          />
        ))}
      </ul>
    </div>
  );
}

/** PUB-09 `/hsc/[subject]`: ১ম পত্র, ২য় পত্র (a one-paper subject: one row named after the subject). */
export function HscPapersScreen({ data }: { data: HscPaperListDTO }) {
  const { c } = useStudent();
  const count = useCount();
  return (
    <div className="flex flex-col gap-6" data-testid="hsc-papers">
      <Header
        crumbs={hscCrumbs({ subject: data.subject }, c.student)}
        title={data.subject.nameBn}
        sub={c.student.hsc.choosePaper}
      />
      <ul className={LIST_CLASS}>
        {data.items.map((p) => (
          <ListRow
            key={p.slug}
            href={hscHref.chapters(data.subject.slug, p.slug)}
            title={hscPaperName(data.subject, p, c.student)}
            hint={count(p.questionCount)}
          />
        ))}
      </ul>
    </div>
  );
}

/** PUB-10 `/hsc/[subject]/[paper]`: chapters in order; a chapter with no questions keeps its row. */
export function HscChaptersScreen({ data }: { data: HscChapterListDTO }) {
  const { lang, c } = useStudent();
  const count = useCount();
  return (
    <div className="flex flex-col gap-6" data-testid="hsc-chapters">
      <Header
        crumbs={hscCrumbs({ subject: data.subject, paper: data.paper }, c.student)}
        title={hscPaperName(data.subject, data.paper, c.student)}
        sub={c.student.hsc.chooseChapter}
      />
      <ul className={LIST_CLASS}>
        {data.items.map((ch) => (
          <ListRow
            key={ch.slug}
            href={hscHref.chapter(data.subject.slug, data.paper.slug, ch.slug)}
            title={hscChapterName(ch, c.student, lang)}
            hint={count(ch.questionCount)}
          />
        ))}
      </ul>
    </div>
  );
}

type Block = { key: string; stimulus: PublicQuestionDTO['stimulus']; members: PublicQuestionDTO[] };

/** Consecutive questions sharing a passage form one block: the passage is drawn once (PRD D.3.8). */
function blocks(items: PublicQuestionDTO[]): Block[] {
  const out: Block[] = [];
  for (const q of items) {
    const last = out[out.length - 1];
    if (q.stimulus && last?.stimulus?.id === q.stimulus.id) last.members.push(q);
    else out.push({ key: q.publicCode, stimulus: q.stimulus, members: [q] });
  }
  return out;
}

function StemRow({ q }: { q: PublicQuestionDTO }) {
  const { c } = useStudent();
  return (
    <li className="flex flex-col gap-2" data-testid="chapter-question">
      <StatusDot code={q.publicCode} />
      <Rich html={q.stemHtml} labels={richLabels(c.q)} className="text-body" />
      {/* PUB-11 exit: question → PUB-07. The public code stays in the URL only. */}
      <Link
        href={STUDENT_ROUTES.question(q.publicCode)}
        className="inline-flex min-h-12 items-center self-start text-ui text-brand hover:underline"
      >
        {c.student.hsc.openQuestion}
      </Link>
    </li>
  );
}

function TopicChips({ page }: { page: HscChapterPageDTO }) {
  const { lang, c } = useStudent();
  if (page.topics.length === 0) return null;
  return (
    <nav aria-labelledby="topic-chips" className="flex flex-col gap-2">
      <h2 id="topic-chips" className="text-section text-ink">
        {c.student.hsc.topicsTitle}
      </h2>
      <ul className={chipListClass(true)} data-testid="topic-chips">
        {page.topics.map((t, i) => (
          <li key={t.slug}>
            <BoardChip
              href={hscHref.topic(page.subject.slug, page.paper.slug, page.chapter.slug, t.slug)}
            >
              {numberedTopicName(i + 1, t.nameBn, c.student, lang)}
            </BoardChip>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface HscChapterPreview {
  loadingMore?: boolean;
  moreFailed?: boolean;
  searchOpen?: boolean;
  /** Signed-in status dots, fixed (no network). */
  personal?: PersonalPreview;
  /** Gallery: the signed-in state is fixed (no network), so no Premium resume request is made. */
  signedIn?: boolean;
}

/**
 * OV-08 from PUB-11/12: search inside this chapter. Subject, paper and chapter are fixed; টাইপ, type and "board
 * appeared" come from the page itself (no extra request on an ISR page). Applying opens `/search`, where board and
 * year filters (and the student's own status) are offered too.
 */
function ChapterSearch({ page, open: startOpen }: { page: HscChapterPageDTO; open?: boolean }) {
  const { c } = useStudent();
  const f = c.student.search.filters;
  const [open, setOpen] = useState(startOpen ?? false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="tap inline-flex min-h-12 items-center gap-2 self-start rounded-pill border-[1.5px] border-control bg-surface px-4 text-ui text-ink hover:bg-tint"
        data-testid="chapter-search"
      >
        <SlidersIcon size={18} />
        {f.searchChapter}
      </button>
      <SearchFiltersSheet
        open={open}
        onClose={() => setOpen(false)}
        title={f.searchChapter}
        lockScope
        signedIn={false}
        params={{
          subject: page.subject.slug,
          paper: page.paper.slug,
          chapter: page.chapter.slug,
          ...(page.topic ? { topic: page.topic.slug } : {}),
        }}
        facets={{
          subjects: [],
          topics: page.topics.map((t) => ({ slug: t.slug, nameBn: t.nameBn })),
          boards: [],
          years: null,
        }}
      />
    </>
  );
}

/**
 * PUB-11 `/hsc/[subject]/[paper]/[chapter]` and PUB-12 `…/[topic]`: heading, count, topic chips (chapter page),
 * first 10 stems from the ISR HTML, then "আরও দেখাও" from GET /api/hsc/…, re-validated with the strict schema.
 * The sticky primary "এই অধ্যায় / টপিক অনুশীলন করো" opens a practice session (P2-S2, STU-02).
 */
export function HscChapterScreen({
  page,
  preview,
}: {
  page: HscChapterPageDTO;
  preview?: HscChapterPreview;
}) {
  const { lang, c } = useStudent();
  const h = c.student.hsc;
  const [items, setItems] = useState(page.items);
  const [nextCursor, setNextCursor] = useState(page.nextCursor);
  const [loadingMore, setLoadingMore] = useState(preview?.loadingMore ?? false);
  const [moreFailed, setMoreFailed] = useState(preview?.moreFailed ?? false);
  // The free-preview wall (P2-S10a). The ISR page is the guest / Free view for everyone; a Premium student's browser asks
  // for the rest once it knows there is a session, and the server answers from the database as that person.
  const [locked, setLocked] = useState<LockedDTO | null>(page.locked ?? null);
  const signedIn = useSignedIn(preview?.signedIn);
  const topic = page.topic;
  const api = `/api${hscHref.chapter(page.subject.slug, page.paper.slug, page.chapter.slug)}`;

  const fetchPage = useCallback(
    async (cursor: string) => {
      const q = new URLSearchParams({ cursor });
      if (topic) q.set('topic', topic.slug);
      // A signed-in student sends the session cookie (the answer is theirs, not the cached guest copy).
      const res = await fetch(`${api}?${q.toString()}`, {
        credentials: signedIn ? 'same-origin' : 'omit',
      });
      if (!res.ok) throw new Error(String(res.status));
      return chapterQuestionPageSchema.parse(await res.json());
    },
    [api, signedIn, topic],
  );
  const append = useCallback((more: Awaited<ReturnType<typeof fetchPage>>) => {
    setItems((have) => {
      const known = new Set(have.map((i) => i.publicCode));
      return [...have, ...more.items.filter((i) => !known.has(i.publicCode))];
    });
    setNextCursor(more.nextCursor);
    setLocked(more.locked ?? null);
  }, []);

  // A signed-in student on a walled list: ask once for what comes after the wall. A Premium student gets the rest and the
  // wall goes; a Free student gets the same wall back and nothing changes.
  const resume = locked?.resumeCursor;
  useEffect(() => {
    if (!resume || signedIn !== true || preview) return;
    let live = true;
    fetchPage(resume)
      .then((more) => {
        if (live && !more.locked) append(more);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [resume, signedIn, preview, fetchPage, append]);

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore || preview) return;
    setLoadingMore(true);
    setMoreFailed(false);
    void (async () => {
      try {
        append(await fetchPage(nextCursor));
      } catch {
        setMoreFailed(true);
      } finally {
        setLoadingMore(false);
      }
    })();
  }, [nextCursor, loadingMore, preview, fetchPage, append]);

  const crumbs = hscCrumbs(
    { subject: page.subject, paper: page.paper, chapter: page.chapter, topic: topic ?? undefined },
    c.student,
  );
  const total = topic ? topic.questionCount : page.chapter.questionCount;
  const back = topic
    ? hscHref.chapter(page.subject.slug, page.paper.slug, page.chapter.slug)
    : hscHref.chapters(page.subject.slug, page.paper.slug);

  return (
    <PersonalStatusProvider codes={items.map((i) => i.publicCode)} preview={preview?.personal}>
      <div className="flex flex-col gap-6" data-testid="hsc-chapter">
        <Header
          crumbs={crumbs}
          title={
            topic ? fmt(h.topicName, { name: cleanTopicName(topic.nameBn) }) : page.chapter.nameBn
          }
          sub={total > 0 ? fmt(h.questionCount, { n: formatCount(total, lang) }) : undefined}
        />
        <ChapterSearch page={page} open={preview?.searchOpen} />
        {!topic && <TopicChips page={page} />}
        {items.length === 0 ? (
          <EmptyState
            message={topic ? h.emptyTopic : h.emptyChapter}
            action={
              <LinkButton href={back} variant="secondary">
                {topic ? h.backToChapter : h.otherChapters}
              </LinkButton>
            }
          />
        ) : (
          <>
            <div
              className={cn('flex flex-col items-start gap-2', STICKY_ACTIONS)}
              data-testid="chapter-actions"
            >
              <LinkButton
                href={practiceHref(
                  topic
                    ? {
                        source: 'topic',
                        subject: page.subject.slug,
                        paper: page.paper.slug,
                        chapter: page.chapter.slug,
                        topic: topic.slug,
                      }
                    : {
                        source: 'chapter',
                        subject: page.subject.slug,
                        paper: page.paper.slug,
                        chapter: page.chapter.slug,
                      },
                )}
                variant="primary"
              >
                {topic ? h.practiceTopic : h.practiceChapter}
              </LinkButton>
            </div>
            <ol className="flex flex-col gap-8" data-testid="chapter-questions">
              {blocks(items).flatMap((b) =>
                b.stimulus
                  ? [
                      <li key={b.key} className="flex flex-col gap-4" data-testid="chapter-passage">
                        <StimulusBlock
                          s={{
                            titleBn: b.stimulus.titleBn,
                            bodyHtml: b.stimulus.bodyHtml,
                            range: null,
                          }}
                          labels={c.q}
                          lang={lang}
                        />
                        <ol className="flex flex-col gap-6 border-s-2 border-brand-tint ps-3">
                          {b.members.map((q) => (
                            <StemRow key={q.publicCode} q={q} />
                          ))}
                        </ol>
                      </li>,
                    ]
                  : b.members.map((q) => <StemRow key={q.publicCode} q={q} />),
              )}
            </ol>
          </>
        )}
        {locked && !nextCursor && <UnlockCard remaining={locked.remaining} />}
        {nextCursor && (
          <div className="flex flex-col items-start gap-3" aria-live="polite">
            <Button
              variant="secondary"
              onClick={loadMore}
              loading={loadingMore}
              loadingLabel={c.common.working}
            >
              {c.student.board.loadMore}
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

/** Desktop side column (PUB-11 "topic list column"): the chapter's topics as links, with counts. */
export function HscTopicAside({ page }: { page: HscChapterPageDTO }) {
  const { lang, c } = useStudent();
  if (page.topics.length === 0) return null;
  return (
    <nav aria-labelledby="topic-aside" className="sticky top-20 hidden flex-col gap-2 desktop:flex">
      <h2 id="topic-aside" className="text-section text-ink">
        {c.student.hsc.topicsTitle}
      </h2>
      <ul className="flex flex-col">
        {page.topics.map((t, i) => {
          const on = page.topic?.slug === t.slug;
          return (
            <li key={t.slug}>
              <Link
                href={hscHref.topic(page.subject.slug, page.paper.slug, page.chapter.slug, t.slug)}
                aria-current={on ? 'page' : undefined}
                className="tap flex min-h-12 items-center justify-between gap-3 rounded-control px-2 text-ui text-brand hover:bg-tint aria-[current=page]:bg-brand-tint"
              >
                <span>{numberedTopicName(i + 1, t.nameBn, c.student, lang)}</span>
                <span className="num text-caption text-ink-muted">
                  {formatCount(t.questionCount, lang)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
