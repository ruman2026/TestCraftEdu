'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type { QuestionPreviewDTO } from '@/dto/admin/questions';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { QuestionView } from '@/components/question/question-view';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { ChevronRightIcon } from '@/components/ui/icons';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { QuestionStatusChip, TagChip, TriageBadge } from './badges';

export type QuestionPreviewStatus = 'success' | 'loading' | 'error' | 'offline';
type Width = '360' | '390' | 'full';

/** Formula render failures KaTeX left in stored HTML (`katex-error`): the field and a source excerpt (ADM-08). */
export interface RenderIssueDTO {
  field: string;
  source: string;
}

export function findRenderIssues(q: QuestionPreviewDTO): RenderIssueDTO[] {
  const fields: Array<[string, string | null]> = [
    ['stem', q.stemHtml],
    ...q.options.map((o, i): [string, string] => [`options[${i}]`, o.html]),
    ...q.subQuestions.map((s, i): [string, string] => [`subQuestions[${i}]`, s.promptHtml]),
    ['stimulus', q.stimulus?.bodyHtml ?? null],
    ['explanation', q.explanation?.conceptHtml ?? null],
  ];
  const out: RenderIssueDTO[] = [];
  for (const [field, html] of fields) {
    const m = html ? /<span class="katex-error"[^>]*>([^<]{0,120})/.exec(html) : null;
    if (m) out.push({ field, source: m[1] ?? '' });
  }
  return out;
}

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-pill border-[1.5px] border-control bg-surface p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'tap min-h-11 min-w-12 rounded-pill px-3 text-ui',
            value === o.value ? 'bg-brand text-on-brand' : 'text-ink hover:bg-tint',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function MetaSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-control border border-hairline bg-surface p-3">
      <h2 className="text-ui font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

const versionHref = (q: QuestionPreviewDTO, versionNo: number) =>
  versionNo === q.currentVersionNo
    ? `/admin/questions/${q.publicCode}`
    : `/admin/questions/${q.publicCode}?v=${versionNo}`;

function MetaPanel({ q, t, lang }: { q: QuestionPreviewDTO; t: Dict; lang: Lang }) {
  const m = t.questions.preview.meta;
  const none = <p className="text-caption text-ink-muted">{m.none}</p>;
  return (
    <aside className="flex flex-col gap-3" aria-label={m.title} data-testid="meta-panel">
      <MetaSection title={m.versions}>
        <ul className="flex flex-col gap-1 text-caption text-ink">
          {q.versions.map((v) => (
            <li key={v.versionNo} className="flex flex-wrap items-center gap-2">
              <span className="num">v{formatCount(v.versionNo, lang)}</span>
              <span className="text-ink-muted">{v.changeKind}</span>
              {v.isCurrent && <TagChip tone="info">{m.current}</TagChip>}
              {v.versionNo !== q.versionNo && (
                <Link
                  href={versionHref(q, v.versionNo)}
                  className="inline-flex min-h-11 items-center text-brand underline"
                >
                  {m.view}
                </Link>
              )}
              {v.changeNote && <span className="w-full text-ink-muted">{v.changeNote}</span>}
            </li>
          ))}
        </ul>
      </MetaSection>

      <MetaSection title={m.mappings}>
        {q.mappings.length === 0 ? (
          <p className="text-caption text-warning-text">{m.noMapping}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-caption text-ink">
            {q.mappings.map((x, i) => (
              <li key={i}>
                {x.subjectNameBn} · {x.paperNameBn} · {x.chapterNameBn}
                {x.topicNameBn ? ` · ${x.topicNameBn}` : ''}
                {x.isPrimary && <span className="ms-2 text-ink-muted">({m.primary})</span>}
              </li>
            ))}
          </ul>
        )}
      </MetaSection>

      <MetaSection title={m.appearances}>
        {q.appearances.length === 0 ? (
          none
        ) : (
          <ul className="flex flex-col gap-2 text-caption text-ink">
            {q.appearances.map((a, i) => (
              <li key={i} className="flex flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span>
                    {a.bodyNameBn} <span className="num">{formatCount(a.year, lang)}</span> ·{' '}
                    {a.section}
                  </span>
                  {a.isAllBoards && <TagChip tone="info">{t.questions.badges.allBoards}</TagChip>}
                  {a.syllabusVariantNameBn && (
                    <TagChip tone="info">{t.questions.badges.shortSyllabus}</TagChip>
                  )}
                </span>
                <span className="text-ink-muted">
                  {fmt(m.questionNo, { n: a.questionNumberLabel })} ·{' '}
                  {fmt(m.printedVersion, { n: formatCount(a.printedVersionNo, lang) })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </MetaSection>

      <MetaSection title={m.family}>
        {!q.family ? (
          none
        ) : (
          <div className="flex flex-col gap-1 text-caption text-ink">
            <span className="num text-ink-muted">
              {q.family.familyKey} · {q.family.variantType}
            </span>
            <ul className="flex flex-wrap gap-2">
              {q.family.members.map((x) => (
                <li key={x.publicCode} className="num">
                  {x.isThis ? (
                    <span className="rounded-pill bg-brand-tint px-2 py-0.5">
                      {x.publicCode} ({m.familyThis})
                    </span>
                  ) : (
                    <Link
                      href={`/admin/questions/${x.publicCode}`}
                      className="text-brand underline"
                    >
                      {x.publicCode}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </MetaSection>

      <MetaSection title={m.triage}>
        <div className="flex flex-wrap items-center gap-2">
          <TriageBadge t={t} triage={q.triage} />
          {q.triageCodes.map((c) => (
            <span key={c} className="num text-caption text-ink-muted">
              {c}
            </span>
          ))}
        </div>
        <p className="text-caption text-ink-muted">
          {m.verification}: {t.questions.preview.verifications[q.verification]}
        </p>
      </MetaSection>

      <MetaSection title={m.rights}>
        <p className="text-caption text-ink-muted">
          {q.rights.status}
          {q.rights.sourceType ? ` · ${q.rights.sourceType}` : ''}
        </p>
        {q.rights.sourceNote && <p className="text-caption text-ink">{q.rights.sourceNote}</p>}
      </MetaSection>
    </aside>
  );
}

/** ADM-08: read-only preview with the student renderer. Desktop: preview left, metadata right. */
export function QuestionPreviewView({
  t,
  lang,
  user,
  nav,
  status,
  question,
  referenceId,
  signOutAction,
  onRetry,
  initialWidth = 'full',
}: {
  t: Dict;
  lang: Lang;
  user: ShellUser;
  nav: NavItem[];
  status: QuestionPreviewStatus;
  question: QuestionPreviewDTO | null;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
  initialWidth?: Width;
}) {
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const [width, setWidth] = useState<Width>(initialWidth);
  const p = t.questions.preview;
  const issues = question ? findRenderIssues(question) : [];

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/questions"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[1120px] flex-col gap-4">
        <nav aria-label={p.back}>
          <Link
            href="/admin/questions"
            className="inline-flex min-h-11 items-center gap-1 text-ui text-brand"
          >
            <ChevronRightIcon size={16} className="rotate-180" />
            {p.back}
          </Link>
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <h1 className="num text-title text-ink desktop:text-display">
            {question?.publicCode ?? p.title}
          </h1>
          {question && (
            <>
              <QuestionStatusChip t={t} status={question.status} />
              <TriageBadge t={t} triage={question.triage} />
              {question.isSample && <TagChip>{t.questions.badges.sample}</TagChip>}
              {question.examOnly && <TagChip tone="info">{t.questions.badges.examOnly}</TagChip>}
              <span className="num text-caption text-ink-muted">
                {fmt(p.version, { n: formatCount(question.versionNo, lang) })}
              </span>
              <Link
                href={`/admin/questions/${question.publicCode}/edit`}
                className={buttonClass('secondary')}
              >
                {t.contentAdmin.list.edit}
              </Link>
            </>
          )}
        </div>

        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={p.loadingLabel} delayMs={0}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-10 w-2/3" />
              <Skeleton className="h-40" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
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

        {(status === 'success' || status === 'offline') && question && (
          <>
            {question.isSample ? (
              <Banner tone="warning">{p.sampleBanner}</Banner>
            ) : (
              question.verification === 'UNVERIFIED' && (
                <Banner tone="warning">{p.unverifiedBanner}</Banner>
              )
            )}
            {issues.length > 0 && (
              <Banner tone="error">
                <p>{p.renderIssue}</p>
                <ul className="mt-1 text-caption">
                  {issues.map((i) => (
                    <li key={i.field}>
                      {p.renderIssueField}: <span className="num">{i.field}</span> ·{' '}
                      {p.renderIssueSource}: <span className="num">{i.source}</span>
                    </li>
                  ))}
                </ul>
              </Banner>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Segmented<Width>
                label={p.widthLabel}
                value={width}
                onChange={setWidth}
                options={[
                  { value: '360', label: p.width360 },
                  { value: '390', label: p.width390 },
                  { value: 'full', label: p.widthFull },
                ]}
              />
              {question.printedVersionNos.length > 0 && (
                <>
                  <TagChip tone="info">{p.editedAfterExam}</TagChip>
                  {question.printedVersionNos.map((n) => {
                    const on = question.versionNo === n;
                    return (
                      <Link
                        key={n}
                        href={versionHref(question, on ? question.currentVersionNo : n)}
                        aria-current={on ? 'true' : undefined}
                        data-testid="printed-toggle"
                        className={cn(
                          'tap inline-flex min-h-11 items-center rounded-pill border-[1.5px] px-4 text-ui',
                          on
                            ? 'border-brand bg-brand-tint text-brand'
                            : 'border-control bg-surface text-ink',
                        )}
                      >
                        {on ? p.backToCurrent : p.viewPrinted}
                        {question.printedVersionNos.length > 1 && (
                          <span className="num ms-1">({formatCount(n, lang)})</span>
                        )}
                      </Link>
                    );
                  })}
                </>
              )}
            </div>
            {question.versionNo !== question.currentVersionNo && (
              <Banner tone="warning">
                <p>
                  {fmt(
                    question.printedVersionNos.includes(question.versionNo)
                      ? p.viewingPrinted
                      : p.viewingOld,
                    { n: formatCount(question.versionNo, lang) },
                  )}{' '}
                  <Link
                    href={versionHref(question, question.currentVersionNo)}
                    className="underline"
                  >
                    {p.backToCurrent}
                  </Link>
                </p>
              </Banner>
            )}

            <div className="grid grid-cols-1 gap-6 desktop:grid-cols-[minmax(0,1fr)_340px]">
              <div
                data-testid="preview-frame"
                data-width={width}
                style={width === 'full' ? undefined : { maxWidth: `${width}px` }}
                className="w-full min-w-0 justify-self-start rounded-control border border-hairline bg-paper p-4"
              >
                <QuestionView q={question} t={t} lang={lang} />
              </div>
              <MetaPanel q={question} t={t} lang={lang} />
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
