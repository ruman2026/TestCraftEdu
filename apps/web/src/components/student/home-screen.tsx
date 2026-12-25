'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Lang } from '@/i18n';
import type { RecentPaper } from '@/lib/recent-papers';
import { useSignedIn } from '@/lib/use-signed-in';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import {
  BookmarkIcon,
  BookOpenIcon,
  ChevronRightIcon,
  FileTextIcon,
  RotateCcwIcon,
  TimerIcon,
  UserIcon,
} from '@/components/ui/icons';
import { BoardChip, RecentPapers, chipListClass } from './board-chips';
import type { StudentCopy } from './copy';
import { HomeStripsLive, type HomeStripsView } from './home-strips';
import { LIST_CLASS, ListRow } from './list-row';
import { useStudent } from './student-context';

// PUB-01 Home (P2-S1). The ISR HTML is the guest view; whether the visitor is signed in is decided in the browser
// after hydration (PRD K.7: personal state loads client-side), so the page stays cacheable for everyone. The recent
// board papers (K.5, device-local) also appear only after hydration.

export interface HomeBoard {
  slug: string;
  nameBn: string;
  nameEn: string;
}

export interface HomeViewProps {
  c: StudentCopy;
  lang: Lang;
  /** Boards with published board papers (live data); empty = the chips section is not shown. */
  boards: HomeBoard[];
  signedIn: boolean;
  /** Resume card, goal ring and streak for signed-in students (P2-S4), above the entries. */
  widgets?: ReactNode;
  /** Preview gallery and tests: fixed recent papers instead of this device's. */
  recent?: RecentPaper[];
}

/** Pure Home view: what a first-time visitor sees first is what the site is, then where to tap. */
export function HomeView({ c, lang, boards, signedIn, widgets, recent }: HomeViewProps) {
  const h = c.student.home;
  return (
    <div
      className="flex flex-col gap-8"
      data-testid="home"
      data-signed-in={signedIn ? 'true' : 'false'}
    >
      <h1 className="text-title text-ink desktop:text-display">{h.tagline}</h1>

      {signedIn && widgets}

      <RecentPapers preview={recent} />

      {boards.length > 0 && (
        <section aria-labelledby="home-boards" className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h2 id="home-boards" className="text-section text-ink">
              {h.boardsTitle}
            </h2>
            <Link
              href="/board"
              className="inline-flex min-h-12 shrink-0 items-center gap-1 text-ui text-brand hover:underline"
            >
              {h.allBoards}
              <ChevronRightIcon size={16} />
            </Link>
          </div>
          {/* §4.4.7 step 1: one row of chips, scrolls sideways on a phone, wraps on wider screens */}
          <ul className={chipListClass()}>
            {boards.map((b) => (
              <li key={b.slug} className="shrink-0">
                <BoardChip href={STUDENT_ROUTES.board(b.slug)}>
                  {lang === 'bn' ? b.nameBn : b.nameEn}
                </BoardChip>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="home-start" className="flex flex-col gap-2">
        <h2 id="home-start" className="text-section text-ink">
          {h.startTitle}
        </h2>
        <ul className={LIST_CLASS} data-testid="home-entries">
          <ListRow href="/board" Icon={FileTextIcon} title={h.board} hint={h.boardHint} />
          <ListRow
            href={STUDENT_ROUTES.chapters}
            Icon={BookOpenIcon}
            title={h.chapter}
            hint={h.chapterHint}
          />
          <ListRow href="/exams" Icon={TimerIcon} title={h.exams} hint={h.examsHint} />
          {/* A first-time guest has no mistakes yet, so the row is for signed-in students only. */}
          {signedIn && (
            <ListRow
              href={STUDENT_ROUTES.mistakes}
              Icon={RotateCcwIcon}
              title={h.mistakes}
              hint={h.mistakesHint}
            />
          )}
          {signedIn && (
            <ListRow
              href={STUDENT_ROUTES.bookmarks}
              Icon={BookmarkIcon}
              title={h.bookmarks}
              hint={h.bookmarksHint}
            />
          )}
          {signedIn && (
            <ListRow
              href={STUDENT_ROUTES.settings}
              Icon={UserIcon}
              title={h.settings}
              hint={h.settingsHint}
            />
          )}
        </ul>
      </section>
    </div>
  );
}

export function HomeScreen({
  boards,
  preview,
}: {
  boards: HomeBoard[];
  /** Preview gallery and tests: a fixed signed-in state, no network. */
  preview?: { signedIn: boolean; recent?: RecentPaper[]; strips?: HomeStripsView };
}) {
  const { lang, c } = useStudent();
  // Unknown, offline or failed: stay on the guest view.
  const signedIn = useSignedIn(preview?.signedIn) ?? false;
  return (
    <HomeView
      c={c}
      lang={lang}
      boards={boards}
      signedIn={signedIn}
      widgets={signedIn ? <HomeStripsLive preview={preview?.strips} /> : undefined}
      recent={preview?.recent}
    />
  );
}
