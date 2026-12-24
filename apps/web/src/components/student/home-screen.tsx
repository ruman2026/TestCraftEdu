'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import type { Lang } from '@/i18n';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import {
  BookOpenIcon,
  ChevronRightIcon,
  FileTextIcon,
  RotateCcwIcon,
  TimerIcon,
} from '@/components/ui/icons';
import type { StudentCopy } from './copy';
import { useStudent } from './student-context';

// PUB-01 Home (P2-S1). The ISR HTML is the guest view; whether the visitor is signed in is decided in the browser
// after hydration (PRD K.7: personal state loads client-side), so the page stays cacheable for everyone.

export interface HomeBoard {
  slug: string;
  nameBn: string;
  nameEn: string;
}

type RowIcon = (p: { size?: number }) => ReactNode;

function EntryRow({
  href,
  Icon,
  title,
  hint,
}: {
  href: string;
  Icon: RowIcon;
  title: string;
  hint: string;
}) {
  return (
    <li>
      <Link href={href} className="tap flex min-h-16 items-center gap-4 py-3 hover:bg-tint">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-brand-tint text-brand">
          <Icon size={22} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-ui text-ink">{title}</span>
          <span className="text-caption text-ink-muted">{hint}</span>
        </span>
        <ChevronRightIcon size={20} className="shrink-0 text-ink-subtle" />
      </Link>
    </li>
  );
}

export interface HomeViewProps {
  c: StudentCopy;
  lang: Lang;
  /** Boards with published board papers (live data); empty = the chips section is not shown. */
  boards: HomeBoard[];
  signedIn: boolean;
  /** P2-S4: resume card, goal ring and streak for signed-in students go here (above the entries). */
  widgets?: ReactNode;
}

/** Pure Home view: what a first-time visitor sees first is what the site is, then where to tap. */
export function HomeView({ c, lang, boards, signedIn, widgets }: HomeViewProps) {
  const h = c.student.home;
  return (
    <div
      className="flex flex-col gap-8"
      data-testid="home"
      data-signed-in={signedIn ? 'true' : 'false'}
    >
      <h1 className="text-title text-ink desktop:text-display">{h.tagline}</h1>

      {signedIn && widgets}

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
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 tablet:mx-0 tablet:flex-wrap tablet:overflow-visible tablet:px-0">
            {boards.map((b) => (
              <li key={b.slug} className="shrink-0">
                <Link
                  href={STUDENT_ROUTES.board(b.slug)}
                  className="tap group inline-flex min-h-12 items-center"
                >
                  <span className="rounded-pill border-[1.5px] border-control bg-surface px-4 py-1.5 text-ui whitespace-nowrap text-ink group-hover:bg-tint">
                    {lang === 'bn' ? b.nameBn : b.nameEn}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="home-start" className="flex flex-col gap-2">
        <h2 id="home-start" className="text-section text-ink">
          {h.startTitle}
        </h2>
        <ul
          className="flex flex-col divide-y divide-hairline border-y border-hairline"
          data-testid="home-entries"
        >
          <EntryRow href="/board" Icon={FileTextIcon} title={h.board} hint={h.boardHint} />
          <EntryRow
            href={STUDENT_ROUTES.chapters}
            Icon={BookOpenIcon}
            title={h.chapter}
            hint={h.chapterHint}
          />
          <EntryRow href="/exams" Icon={TimerIcon} title={h.exams} hint={h.examsHint} />
          {/* A first-time guest has no mistakes yet, so the row is for signed-in students only. */}
          {signedIn && (
            <EntryRow
              href={STUDENT_ROUTES.mistakes}
              Icon={RotateCcwIcon}
              title={h.mistakes}
              hint={h.mistakesHint}
            />
          )}
        </ul>
      </section>
    </div>
  );
}

/** Better Auth's session endpoint; only "is there a user" is read from it. */
const SESSION_URL = '/api/auth/get-session';

export function HomeScreen({
  boards,
  preview,
}: {
  boards: HomeBoard[];
  /** Preview gallery and tests: a fixed signed-in state, no network. */
  preview?: { signedIn: boolean };
}) {
  const { lang, c } = useStudent();
  const [signedIn, setSignedIn] = useState(preview?.signedIn ?? false);
  useEffect(() => {
    if (preview) return;
    let live = true;
    fetch(SESSION_URL, { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<unknown>) : null))
      .then((j) => {
        if (!live) return;
        const user =
          j && typeof j === 'object' && 'user' in j ? (j as { user: unknown }).user : null;
        setSignedIn(Boolean(user));
      })
      .catch(() => undefined); // offline or failed: stay on the guest view
    return () => {
      live = false;
    };
  }, [preview]);
  return <HomeView c={c} lang={lang} boards={boards} signedIn={signedIn} />;
}
