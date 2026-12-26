'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import type {
  FilterOptionsDTO,
  QuestionKind,
  QuestionListFilters,
  QuestionListItemDTO,
  QuestionStatusDTO,
  RightsStatusDTO,
  TriageDTO,
} from '@/dto/admin/questions';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { QuestionStatusChip, TagChip, TriageBadge } from './badges';
import { BulkBar, type BulkRun } from './bulk-bar';

export type QuestionListStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

const TRIAGE: TriageDTO[] = ['GREEN', 'YELLOW', 'RED', 'NOT_RUN'];
const TYPES: QuestionKind[] = ['MCQ', 'CQ'];
const STATUSES: QuestionStatusDTO[] = ['DRAFT', 'PUBLISHED', 'HIDDEN_PENDING_REVIEW', 'ARCHIVED'];
const RIGHTS: RightsStatusDTO[] = [
  'UNKNOWN',
  'ORIGINAL',
  'OFFICIAL_EXAM_PAPER',
  'LICENSED',
  'TEACHER_OWNED',
  'THIRD_PARTY_UNLICENSED',
];

/** True while focus is somewhere the list's single-letter shortcuts must not steal keys from. */
function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  // A focused row checkbox is not text entry: X / J / K must keep working right after ticking a row with the mouse.
  if (target instanceof HTMLInputElement && (target.type === 'checkbox' || target.type === 'radio'))
    return false;
  return target.closest('input, textarea, select, [contenteditable="true"]') !== null;
}
function interactive(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.closest('a, button, summary') !== null;
}

/** A card body that links to ADM-08 unless the viewer may only read the list (that page needs `question.edit`). */
function Wrap({
  link,
  className,
  children,
}: {
  link: string | null;
  className: string;
  children: ReactNode;
}) {
  return link ? (
    <Link href={link} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className.replace('hover:bg-tint', '')}>{children}</div>
  );
}

function Chips({ t, q }: { t: Dict; q: QuestionListItemDTO }) {
  return (
    <>
      {q.isSample && <TagChip>{t.questions.badges.sample}</TagChip>}
      {q.examOnly && <TagChip tone="info">{t.questions.badges.examOnly}</TagChip>}
    </>
  );
}

/**
 * ADM-07 question list (P1-S8, upgraded in P2-S9a, PRD J.3): GET filters, cursor "more", row selection with the
 * J / K / X / Enter keys and the bulk bar. `readOnly` (the payments Admin) hides selection, bulk and edit links.
 * Selection lives in component state only; the bulk bar calls `onBulkRun` and the page revalidates.
 */
export function QuestionListView({
  t,
  user,
  nav,
  status,
  items,
  filters,
  options,
  moreHref,
  readOnly = false,
  canPublish = true,
  referenceId,
  signOutAction,
  onRetry,
  onBulkRun,
  preview,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: QuestionListStatus;
  items: QuestionListItemDTO[];
  filters: QuestionListFilters;
  options: FilterOptionsDTO;
  moreHref?: string | null;
  /** No selection, no bulk bar, no edit links: ADM-07 for an Admin who only reads (PRD J.3, C.0). */
  readOnly?: boolean;
  /** Publish, unpublish and archive in the bulk bar need `question.publish`. */
  canPublish?: boolean;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
  onBulkRun?: BulkRun;
  /** Gallery only: start with the first N rows selected (shows the bulk bar). */
  preview?: { selected?: number };
}) {
  const router = useRouter();
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const f = t.questions.filters;
  const c = t.contentAdmin.list;
  const all = { value: '', label: f.all };
  // `examOnly: false` ("only regular questions") is a real filter; the other booleans are only active when true.
  const filtered = Object.entries(filters).some(
    ([k, v]) => v !== undefined && (v !== false || k === 'examOnly'),
  );
  const href = (code: string) => `/admin/questions/${code}`;
  const editHref = (code: string) => `/admin/questions/${code}/edit`;
  const type = (k: QuestionKind) => t.questions.type[k];

  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(items.slice(0, preview?.selected ?? 0).map((q) => q.publicCode)),
  );
  const [active, setActive] = useState(-1);
  const codes = useMemo(() => items.map((q) => q.publicCode), [items]);
  const selectedCodes = codes.filter((x) => selected.has(x));
  const showRows = status === 'success' || status === 'offline';

  // A new page of results (filter, "more", a bulk run that re-rendered the list) drops selections that left the page.
  useEffect(() => {
    setSelected((prev) => {
      const keep = new Set([...prev].filter((x) => codes.includes(x)));
      return keep.size === prev.size ? prev : keep;
    });
    setActive((i) => (i >= codes.length ? codes.length - 1 : i));
  }, [codes]);

  const toggle = (code: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  const allOnPage = codes.length > 0 && codes.every((x) => selected.has(x));
  const toggleAll = () => setSelected(allOnPage ? new Set() : new Set(codes));

  // J / K move the highlighted row, X selects it, Enter opens it (PRD J.3). Never while typing, inside a dialog, or on
  // a focused link/button (their own Enter must keep working).
  useEffect(() => {
    if (!showRows) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (typing(e.target) || document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      if (key === 'j' || key === 'k') {
        e.preventDefault();
        setActive((i) =>
          key === 'j' ? Math.min(codes.length - 1, i + 1) : Math.max(0, i === -1 ? 0 : i - 1),
        );
      } else if (key === 'x' && !readOnly && active >= 0) {
        const code = codes[active];
        if (code) {
          e.preventDefault();
          toggle(code);
        }
      } else if (key === 'enter' && active >= 0 && !interactive(e.target)) {
        const code = codes[active];
        if (code) {
          e.preventDefault();
          if (!readOnly) router.push(editHref(code));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // `toggle` and the href helpers are stable in behaviour; the list and the cursor are what the handler reads.
  }, [showRows, codes, active, readOnly, router]);

  // Keep the highlighted row on screen (the visible one: cards below tablet, table above).
  useEffect(() => {
    const code = codes[active];
    if (!code) return;
    const rows = Array.from(document.querySelectorAll<HTMLElement>(`[data-row="${code}"]`));
    rows.find((el) => el.offsetParent !== null)?.scrollIntoView({ block: 'nearest' });
  }, [active, codes]);

  const rowCls = (code: string) =>
    codes[active] === code ? 'outline outline-2 -outline-offset-2 outline-brand' : '';

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/questions"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[1040px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title text-ink desktop:text-display">{t.questions.listTitle}</h1>
          {!readOnly && (
            <Link href="/admin/questions/new" className={buttonClass('primary')}>
              {c.new}
            </Link>
          )}
        </div>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {readOnly && <Banner tone="info">{c.readOnly}</Banner>}

        <form
          method="get"
          action="/admin/questions"
          aria-label={f.title}
          className="grid grid-cols-1 gap-3 tablet:grid-cols-2 desktop:grid-cols-3"
        >
          <SelectField
            name="subject"
            label={f.subject}
            defaultValue={filters.subject ?? ''}
            options={[all, ...options.subjects.map((s) => ({ value: s.code, label: s.nameBn }))]}
          />
          <SelectField
            name="paper"
            label={f.paper}
            defaultValue={filters.paperId ?? ''}
            options={[all, ...options.papers.map((p) => ({ value: p.id, label: p.nameBn }))]}
          />
          <SelectField
            name="chapter"
            label={f.chapter}
            defaultValue={filters.chapterId ?? ''}
            options={[all, ...options.chapters.map((x) => ({ value: x.id, label: x.nameBn }))]}
          />
          {options.topics.length > 0 && (
            <SelectField
              name="topic"
              label={c.filters.topic}
              defaultValue={filters.topicId ?? ''}
              options={[all, ...options.topics.map((x) => ({ value: x.id, label: x.nameBn }))]}
            />
          )}
          <SelectField
            name="status"
            label={c.filters.status}
            defaultValue={filters.status ?? ''}
            options={[all, ...STATUSES.map((v) => ({ value: v, label: t.questions.status[v] }))]}
          />
          <SelectField
            name="triage"
            label={f.triage}
            defaultValue={filters.triage ?? ''}
            options={[all, ...TRIAGE.map((v) => ({ value: v, label: t.questions.triage[v] }))]}
          />
          <SelectField
            name="type"
            label={f.type}
            defaultValue={filters.type ?? ''}
            options={[all, ...TYPES.map((v) => ({ value: v, label: type(v) }))]}
          />
          <SelectField
            name="examonly"
            label={c.filters.examOnly}
            defaultValue={filters.examOnly === undefined ? '' : filters.examOnly ? '1' : '0'}
            options={[
              all,
              { value: '1', label: c.filters.yes },
              { value: '0', label: c.filters.no },
            ]}
          />
          <SelectField
            name="rights"
            label={c.filters.rights}
            defaultValue={filters.rights ?? ''}
            options={[all, ...RIGHTS.map((v) => ({ value: v, label: c.rights[v] }))]}
          />
          <label className="flex min-h-12 items-center gap-3 self-end text-ui text-ink">
            <input
              type="checkbox"
              name="needs"
              value="1"
              defaultChecked={filters.needsChapter === true}
              className="size-6 accent-[var(--color-brand)]"
            />
            {t.questions.needsChapter}
          </label>
          <div className="flex flex-wrap gap-2 tablet:col-span-2 desktop:col-span-3">
            <button type="submit" className={buttonClass('primary')}>
              {f.apply}
            </button>
            {filtered && (
              <Link href="/admin/questions" className={buttonClass('ghost')}>
                {f.clear}
              </Link>
            )}
          </div>
        </form>

        {showRows && (
          <p className="hidden text-caption text-ink-muted desktop:block">{c.shortcuts}</p>
        )}

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          </DelayedSkeleton>
        )}

        {status === 'error' && (
          <ErrorState
            message={t.system.error.title}
            referenceLabel={t.common.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={onRetry}>
                {t.common.retry}
              </Button>
            }
          />
        )}

        {status === 'empty' && (
          <EmptyState
            message={filtered ? t.questions.empty : t.questions.emptyAll}
            action={
              filtered ? undefined : (
                <Link href="/admin/imports" className={buttonClass('secondary')}>
                  {t.questions.goImport}
                </Link>
              )
            }
          />
        )}

        {showRows && (
          <>
            {!readOnly && (
              <label className="flex min-h-11 items-center gap-3 text-ui text-ink tablet:hidden">
                <input
                  type="checkbox"
                  checked={allOnPage}
                  onChange={toggleAll}
                  className="size-6 accent-[var(--color-brand)]"
                />
                {c.selectAll}
              </label>
            )}
            <ul className="flex flex-col gap-2 tablet:hidden" data-testid="question-cards">
              {items.map((q) => (
                <li
                  key={q.publicCode}
                  data-row={q.publicCode}
                  aria-current={codes[active] === q.publicCode ? 'true' : undefined}
                  className={`flex items-stretch gap-1 rounded-control border border-hairline bg-surface ${rowCls(q.publicCode)}`}
                >
                  {!readOnly && (
                    <label className="flex min-w-11 items-center justify-center ps-1">
                      <input
                        type="checkbox"
                        checked={selected.has(q.publicCode)}
                        onChange={() => toggle(q.publicCode)}
                        aria-label={fmt(c.selectRow, { code: q.publicCode })}
                        className="size-6 accent-[var(--color-brand)]"
                      />
                    </label>
                  )}
                  <Wrap
                    link={readOnly ? null : href(q.publicCode)}
                    className="flex min-w-0 flex-1 flex-col gap-2 p-3 hover:bg-tint"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="num text-ui text-ink">{q.publicCode}</span>
                      <QuestionStatusChip t={t} status={q.status} />
                      <TriageBadge t={t} triage={q.triage} />
                      <Chips t={t} q={q} />
                    </span>
                    <span
                      className="line-clamp-3 text-ui text-ink"
                      lang={q.language === 'BN' ? 'bn' : 'en'}
                    >
                      {q.stemExcerpt}
                    </span>
                    <span className="text-caption text-ink-muted">
                      {type(q.type)} · {q.chapterLabel ?? t.questions.needsChapter}
                    </span>
                  </Wrap>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto tablet:block">
              <table
                className="w-full border-collapse text-start text-ui"
                data-testid="question-table"
              >
                <thead>
                  <tr className="border-b border-hairline text-caption text-ink-muted">
                    {!readOnly && (
                      <th scope="col" className="w-11 px-3 py-2 text-start font-normal">
                        <input
                          type="checkbox"
                          checked={allOnPage}
                          onChange={toggleAll}
                          aria-label={c.selectAll}
                          className="size-5 accent-[var(--color-brand)]"
                        />
                      </th>
                    )}
                    {(['code', 'stem', 'type', 'chapter', 'status', 'triage'] as const).map((k) => (
                      <th key={k} scope="col" className="px-3 py-2 text-start font-normal">
                        {t.questions.columns[k]}
                      </th>
                    ))}
                    {!readOnly && <th scope="col" className="px-3 py-2" aria-label={c.edit} />}
                  </tr>
                </thead>
                <tbody>
                  {items.map((q) => (
                    <tr
                      key={q.publicCode}
                      data-row={q.publicCode}
                      aria-current={codes[active] === q.publicCode ? 'true' : undefined}
                      className={`h-11 border-b border-hairline align-top ${rowCls(q.publicCode)}`}
                    >
                      {!readOnly && (
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selected.has(q.publicCode)}
                            onChange={() => toggle(q.publicCode)}
                            aria-label={fmt(c.selectRow, { code: q.publicCode })}
                            className="size-5 accent-[var(--color-brand)]"
                          />
                        </td>
                      )}
                      <th scope="row" className="num px-3 py-2 text-start font-normal">
                        {readOnly ? (
                          q.publicCode
                        ) : (
                          <Link href={href(q.publicCode)} className="text-brand underline">
                            {q.publicCode}
                          </Link>
                        )}
                      </th>
                      <td
                        className="max-w-[28rem] px-3 py-2 text-ink"
                        lang={q.language === 'BN' ? 'bn' : 'en'}
                      >
                        <span className="line-clamp-3">{q.stemExcerpt}</span>
                        <span className="mt-1 flex flex-wrap gap-1">
                          <Chips t={t} q={q} />
                        </span>
                      </td>
                      <td className="px-3 py-2 text-ink">{type(q.type)}</td>
                      <td className="px-3 py-2 text-ink">
                        {q.chapterLabel ?? (
                          <span className="text-warning-text">{t.questions.needsChapter}</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <QuestionStatusChip t={t} status={q.status} />
                      </td>
                      <td className="px-3 py-2">
                        <TriageBadge t={t} triage={q.triage} />
                      </td>
                      {!readOnly && (
                        <td className="px-3 py-2">
                          <Link href={editHref(q.publicCode)} className="text-brand underline">
                            {c.edit}
                          </Link>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {moreHref && (
              <div>
                <Link href={moreHref} className={buttonClass('secondary')}>
                  {t.questions.more}
                </Link>
              </div>
            )}
          </>
        )}

        {showRows && !readOnly && (
          <BulkBar
            t={t}
            codes={selectedCodes}
            options={options}
            canPublish={canPublish}
            {...(onBulkRun ? { onRun: onBulkRun } : {})}
            onClear={() => setSelected(new Set())}
          />
        )}
      </div>
    </AdminShell>
  );
}
