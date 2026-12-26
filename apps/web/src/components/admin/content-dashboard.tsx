import Link from 'next/link';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import type { DashboardDTO } from '@/dto/admin/dashboard';
import { buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { NavItem } from '@/lib/admin-nav';

// ADM-01 content progress (PRD J.1): tiles, subject/paper counts, board x year coverage and member activity. Counts
// only, no question text. Every tile that a role may not see arrives as `null` and is simply not drawn.

function Tile({
  label,
  value,
  href,
  warn,
}: {
  label: string;
  value: number;
  href?: string;
  warn?: boolean;
}) {
  const body = (
    <>
      <span
        className={cn('num text-display', warn && value > 0 ? 'text-warning-text' : 'text-ink')}
      >
        {value}
      </span>
      <span className="text-caption text-ink-muted">{label}</span>
    </>
  );
  const cls =
    'flex min-h-20 flex-col justify-between gap-1 rounded-control border border-hairline bg-surface p-3';
  return href ? (
    <Link href={href} className={cn(cls, 'hover:bg-tint')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/**
 * `nav` is the user's menu, already filtered through `authorize`: a tile or cell only becomes a link when the target
 * screen is in it, so no dashboard link ever leads to a 403 (a Content Editor sees plain counts for sources/imports).
 */
export function ContentDashboard({
  t,
  data,
  nav,
}: {
  t: Dict;
  data: DashboardDTO;
  nav: NavItem[];
}) {
  const d = t.contentAdmin.dashboard;
  const tot = data.totals;
  const to = (key: NavItem['key'], href: string) =>
    nav.some((i) => i.key === key) ? href : undefined;
  const sourcesOpen = nav.some((i) => i.key === 'examSources');
  const cell = (body: string, year: number) =>
    data.coverage.cells.find((c) => c.bodyCode === body && c.year === year);
  return (
    <section
      aria-labelledby="dash-h"
      className="flex flex-col gap-6"
      data-testid="content-dashboard"
    >
      <h2 id="dash-h" className="text-section text-ink">
        {d.title}
      </h2>

      <ul className="grid grid-cols-2 gap-3 tablet:grid-cols-3 desktop:grid-cols-4">
        <li>
          <Tile label={d.tiles.published} value={tot.published} />
        </li>
        <li>
          <Tile label={d.tiles.draft} value={tot.draft} />
        </li>
        <li>
          <Tile
            label={d.tiles.needsChapter}
            value={tot.needsChapter}
            href={to('questions', '/admin/questions?needs=1')}
            warn
          />
        </li>
        <li>
          <Tile label={d.tiles.withoutExplanation} value={tot.withoutExplanation} warn />
        </li>
        {tot.openReports !== null && (
          <li>
            <Tile
              label={d.tiles.openReports}
              value={tot.openReports}
              href={to('reports', '/admin/reports')}
              warn
            />
          </li>
        )}
        {tot.pendingPayments !== null && (
          <li>
            <Tile
              label={d.tiles.pendingPayments}
              value={tot.pendingPayments}
              href={to('payments', '/admin/payments')}
              warn
            />
          </li>
        )}
        {tot.importsInProgress !== null && (
          <li>
            <Tile
              label={d.tiles.importsInProgress}
              value={tot.importsInProgress}
              href={to('imports', '/admin/imports')}
            />
          </li>
        )}
        <li>
          <Tile
            label={d.tiles.openDuplicates}
            value={tot.openDuplicates}
            href={to('duplicates', '/admin/duplicates')}
            warn
          />
        </li>
      </ul>

      <div className="flex flex-col gap-2">
        <h3 className="text-ui text-ink">{d.bySubject}</h3>
        {data.subjects.length === 0 ? (
          <p className="text-ui text-ink-muted">{d.noQuestions}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-ui">
              <thead>
                <tr className="border-b border-hairline text-caption text-ink-muted">
                  <th scope="col" className="px-3 py-2 text-start font-normal">
                    {t.questions.filters.subject}
                  </th>
                  <th scope="col" className="px-3 py-2 text-end font-normal">
                    {d.tiles.published}
                  </th>
                  <th scope="col" className="px-3 py-2 text-end font-normal">
                    {d.tiles.draft}
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.subjects.flatMap((s) => [
                  <tr key={s.code} className="border-b border-hairline bg-tint">
                    <th scope="row" className="px-3 py-2 text-start text-ink">
                      {s.nameBn}
                    </th>
                    <td className="num px-3 py-2 text-end">{s.published}</td>
                    <td className="num px-3 py-2 text-end">{s.draft}</td>
                  </tr>,
                  ...s.papers.map((p) => (
                    <tr key={p.id} className="border-b border-hairline">
                      <th scope="row" className="px-3 py-2 ps-6 text-start font-normal text-ink">
                        {to('questions', '/admin/questions') ? (
                          <Link
                            href={`/admin/questions?paper=${p.id}`}
                            className="text-brand underline"
                          >
                            {p.nameBn}
                          </Link>
                        ) : (
                          p.nameBn
                        )}
                      </th>
                      <td className="num px-3 py-2 text-end">{p.published}</td>
                      <td className="num px-3 py-2 text-end">{p.draft}</td>
                    </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-ui text-ink">{d.coverage.title}</h3>
        {data.coverage.cells.length === 0 ? (
          <p className="text-ui text-ink-muted">{d.coverage.empty}</p>
        ) : (
          <>
            <p className="text-caption text-ink-muted">{d.coverage.hint}</p>
            <div className="overflow-x-auto">
              <table className="border-collapse text-start text-ui" data-testid="coverage-grid">
                <thead>
                  <tr className="border-b border-hairline text-caption text-ink-muted">
                    <th scope="col" className="px-3 py-2 text-start font-normal">
                      {d.coverage.board}
                    </th>
                    {data.coverage.years.map((y) => (
                      <th key={y} scope="col" className="num px-3 py-2 text-center font-normal">
                        {y}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.coverage.bodies.map((b) => (
                    <tr key={b.code} className="border-b border-hairline">
                      <th scope="row" className="px-3 py-2 text-start font-normal text-ink">
                        {b.nameBn}
                      </th>
                      {data.coverage.years.map((y) => {
                        const c = cell(b.code, y);
                        if (!c)
                          return (
                            <td
                              key={y}
                              className="px-3 py-2 text-center text-ink-subtle"
                              aria-label="—"
                            >
                              —
                            </td>
                          );
                        const full = c.complete === c.total;
                        const cellCls = cn(
                          'num inline-flex min-h-11 min-w-14 items-center justify-center rounded-control px-2 text-ui',
                          full
                            ? 'bg-success-tint text-success-text'
                            : 'bg-warning-tint text-warning-text',
                        );
                        const cellLabel = fmt(d.coverage.cell, {
                          body: b.nameBn,
                          year: String(y),
                          done: String(c.complete),
                          total: String(c.total),
                        });
                        return (
                          <td key={y} className="px-1 py-1 text-center">
                            {sourcesOpen ? (
                              <Link
                                href={`/admin/exam-sources?year=${y}&incomplete=1`}
                                aria-label={cellLabel}
                                className={cellCls}
                              >
                                {c.complete}/{c.total}
                              </Link>
                            ) : (
                              <span role="img" aria-label={cellLabel} className={cellCls}>
                                {c.complete}/{c.total}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sourcesOpen && (
              <Link href="/admin/exam-sources" className={buttonClass('ghost')}>
                {d.coverage.link}
              </Link>
            )}
          </>
        )}
      </div>

      {data.activity !== null && (
        <div className="flex flex-col gap-2">
          <h3 className="text-ui text-ink">{d.activity.title}</h3>
          {data.activity.length === 0 ? (
            <p className="text-ui text-ink-muted">{d.activity.empty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
              {data.activity.map((a) => (
                <li
                  key={a.name}
                  className="flex min-h-11 items-center justify-between gap-3 py-2 text-ui"
                >
                  <span className="text-ink">{a.name}</span>
                  <span className="num text-ink-muted">
                    {fmt(d.activity.count, { n: String(a.count) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
