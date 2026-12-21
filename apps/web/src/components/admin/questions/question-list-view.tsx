'use client';

import Link from 'next/link';
import type { Dict } from '@/i18n';
import type {
  FilterOptionsDTO,
  QuestionKind,
  QuestionListFilters,
  QuestionListItemDTO,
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

export type QuestionListStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

const TRIAGE: TriageDTO[] = ['GREEN', 'YELLOW', 'RED', 'NOT_RUN'];
const TYPES: QuestionKind[] = ['MCQ', 'CQ'];

function Chips({ t, q }: { t: Dict; q: QuestionListItemDTO }) {
  return (
    <>
      {q.isSample && <TagChip>{t.questions.badges.sample}</TagChip>}
      {q.examOnly && <TagChip tone="info">{t.questions.badges.examOnly}</TagChip>}
    </>
  );
}

/** ADM-07: read-only question list with the "অধ্যায় নেই" filter (B.1 criterion 3). Filters are a plain GET form. */
export function QuestionListView({
  t,
  user,
  nav,
  status,
  items,
  filters,
  options,
  moreHref,
  referenceId,
  signOutAction,
  onRetry,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: QuestionListStatus;
  items: QuestionListItemDTO[];
  filters: QuestionListFilters;
  options: FilterOptionsDTO;
  moreHref?: string | null;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
}) {
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const f = t.questions.filters;
  const all = { value: '', label: f.all };
  const filtered = Object.values(filters).some((v) => v !== undefined && v !== false);
  const href = (code: string) => `/admin/questions/${code}`;
  const type = (k: QuestionKind) => t.questions.type[k];

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/questions"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[1040px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{t.questions.listTitle}</h1>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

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
            options={[all, ...options.chapters.map((c) => ({ value: c.id, label: c.nameBn }))]}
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

        {(status === 'success' || status === 'offline') && (
          <>
            <ul className="flex flex-col gap-2 tablet:hidden" data-testid="question-cards">
              {items.map((q) => (
                <li key={q.publicCode}>
                  <Link
                    href={href(q.publicCode)}
                    className="flex flex-col gap-2 rounded-control border border-hairline bg-surface p-3 hover:bg-tint"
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
                  </Link>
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
                    {(['code', 'stem', 'type', 'chapter', 'status', 'triage'] as const).map((c) => (
                      <th key={c} scope="col" className="px-3 py-2 text-start font-normal">
                        {t.questions.columns[c]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((q) => (
                    <tr key={q.publicCode} className="h-11 border-b border-hairline align-top">
                      <th scope="row" className="num px-3 py-2 text-start font-normal">
                        <Link href={href(q.publicCode)} className="text-brand underline">
                          {q.publicCode}
                        </Link>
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
      </div>
    </AdminShell>
  );
}
