'use client';

import { fmt, formatCount } from '@/i18n';
import type {
  BoardChooserDTO,
  BoardPapersDTO,
  BoardSubjectsDTO,
  BoardYearsDTO,
} from '@/dto/public/questions';
import { LinkButton } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/messages';
import {
  boardCrumbs,
  boardHref,
  boardName,
  boardYearName,
  defaultSection,
  type Crumb,
} from '@/lib/board-nav';
import type { RecentPaper } from '@/lib/recent-papers';
import { BoardChip, RecentPapers, chipListClass } from './board-chips';
import { Breadcrumbs } from './breadcrumbs';
import { LIST_CLASS, ListRow } from './list-row';
import { useStudent } from './student-context';

// Board Questions flow steps 1–4 (PRD C.3, B.2 criterion 1; DESIGN_SYSTEM §4.4.7): Home/চিপ → সাল → বিষয় → পত্র, the
// fourth tap lands on the paper page. Names, slugs and counts only. Board and subject names switch with the UI
// language where the data has both; breadcrumbs and headings keep the Bengali names (as the question page does).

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

/** PUB-02 `/board`: recent papers first (device-local), then every board as a wrapped chip grid. */
export function BoardChooserScreen({
  data,
  recent,
}: {
  data: BoardChooserDTO;
  /** Preview gallery and tests: fixed recent papers instead of this device's. */
  recent?: RecentPaper[];
}) {
  const { lang, c } = useStudent();
  return (
    <div className="flex flex-col gap-8" data-testid="board-chooser">
      <Header crumbs={boardCrumbs({}, c.student, lang)} title={c.student.nav.board} />
      <RecentPapers preview={recent} />
      <section aria-labelledby="board-list" className="flex flex-col gap-2">
        <h2 id="board-list" className="text-section text-ink">
          {c.student.home.boardsTitle}
        </h2>
        <ul className={chipListClass(true)} data-testid="board-chips">
          {data.items.map((b) => (
            <li key={b.slug}>
              <BoardChip href={boardHref.years(b.slug)}>
                {lang === 'bn' ? b.nameBn : b.nameEn}
              </BoardChip>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** PUB-03 `/board/[body]`: years newest first with their published paper counts. */
export function BoardYearsScreen({ data }: { data: BoardYearsDTO }) {
  const { lang, c } = useStudent();
  const b = c.student.board;
  return (
    <div className="flex flex-col gap-6" data-testid="board-years">
      <Header
        crumbs={boardCrumbs({ body: data.body }, c.student, lang)}
        title={boardName(data.body, c.student)}
        sub={data.items.length > 0 ? b.chooseYear : undefined}
      />
      {data.items.length === 0 ? (
        <EmptyState
          message={b.noYears}
          action={
            <LinkButton href={boardHref.chooser} variant="secondary">
              {b.otherBoards}
            </LinkButton>
          }
        />
      ) : (
        <ul className={LIST_CLASS}>
          {data.items.map((y) => (
            <ListRow
              key={y.year}
              href={boardHref.subjects(data.body.slug, y.year)}
              title={formatCount(y.year, lang)}
              hint={fmt(b.paperCount, { n: formatCount(y.paperCount, lang) })}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

/** PUB-04 `/board/[body]/[year]`: subjects with published papers that year. */
export function BoardSubjectsScreen({ data }: { data: BoardSubjectsDTO }) {
  const { lang, c } = useStudent();
  const b = c.student.board;
  return (
    <div className="flex flex-col gap-6" data-testid="board-subjects">
      <Header
        crumbs={boardCrumbs({ body: data.body, year: data.year }, c.student, lang)}
        title={boardYearName(data.body, data.year, c.student, lang)}
        sub={data.items.length > 0 ? b.chooseSubject : undefined}
      />
      {data.items.length === 0 ? (
        <EmptyState
          message={b.noSubjects}
          action={
            <LinkButton href={boardHref.years(data.body.slug)} variant="secondary">
              {b.otherYears}
            </LinkButton>
          }
        />
      ) : (
        <ul className={LIST_CLASS}>
          {data.items.map((s) => (
            <ListRow
              key={s.slug}
              href={boardHref.papers(data.body.slug, data.year, s.slug)}
              title={lang === 'bn' ? s.nameBn : s.nameEn}
              hint={fmt(b.subjectPapers, { n: formatCount(s.paperCount, lang) })}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * PUB-05 `/board/[body]/[year]/[subject]`: one row per paper, straight to its MCQ section (CQ when only CQ exists).
 * A paper with nothing published is listed as "এখনো যোগ হয়নি" and is not a link. A one-paper subject (ICT) is
 * shown by the subject's name, not "একক পত্র".
 */
export function BoardPapersScreen({ data }: { data: BoardPapersDTO }) {
  const { lang, c } = useStudent();
  const b = c.student.board;
  const crumbs = boardCrumbs(
    { body: data.body, year: data.year, subject: data.subject },
    c.student,
    lang,
  );
  const title = fmt(c.student.question.titleBoard, {
    board: boardName(data.body, c.student),
    year: formatCount(data.year, lang),
    paper: data.subject.nameBn,
  });
  return (
    <div className="flex flex-col gap-6" data-testid="board-papers">
      <Header crumbs={crumbs} title={title} sub={b.choosePaper} />
      <ul className={LIST_CLASS}>
        {data.items.map((p) => {
          const section = defaultSection(p.sections);
          return (
            <ListRow
              key={p.slug}
              href={
                section
                  ? boardHref.paper(data.body.slug, data.year, data.subject.slug, p.slug, section)
                  : null
              }
              title={p.isSingle || !p.nameBn ? data.subject.nameBn : p.nameBn}
              hint={
                p.sections.length > 0
                  ? p.sections
                      .map((s) =>
                        fmt(b.sectionCount, {
                          section: b.section[s.section],
                          n: formatCount(s.count, lang),
                        }),
                      )
                      .join(' · ')
                  : b.notAdded
              }
            />
          );
        })}
      </ul>
    </div>
  );
}
