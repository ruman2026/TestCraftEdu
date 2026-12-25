'use client';

import Form from 'next/form';
import { useState } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import {
  SEARCH_KEYS,
  SEARCH_PATH,
  type SearchFacetsDTO,
  type SearchFilterKey,
  type SearchParams,
} from '@/dto/public/search';
import { cleanTopicName, hscChapterName, hscPaperName } from '@/lib/hsc-nav';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import type { StudentCopy } from './copy';
import { useStudent } from './student-context';

// OV-08 (PRD C.5, K.6): search filters. Phone and tablet: a bottom sheet; desktop: the left column of /search. One
// draft, applied with "ফলাফল দেখাও", so a half-made choice never fires a search. Choosing a subject resets the
// paper, chapter and টাইপ below it. "আমার অবস্থা" is offered to signed-in students only (the API ignores it for
// guests). টাইপ choices show the clean name (founder display rule).

type Draft = Omit<SearchParams, 'cursor'>;

const ANY = '';

/**
 * One-of-N choice chips. Toggle buttons (aria-pressed) inside a fieldset, not radio inputs: they carry no form name,
 * so the GET form submits only its hidden search fields (the URL schema is strict; a stray key would void it).
 */
function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T | undefined;
  options: ReadonlyArray<{ value: T | typeof ANY; label: string }>;
  onChange: (v: T | undefined) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-ui text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = (value ?? ANY) === o.value;
          return (
            <button
              key={o.value || 'any'}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.value === ANY ? undefined : (o.value as T))}
              className="tap group inline-flex min-h-12 items-center"
            >
              <span
                className={cn(
                  'rounded-pill border-[1.5px] px-4 py-1.5 text-ui',
                  on
                    ? 'border-brand bg-brand-tint text-brand'
                    : 'border-control bg-surface text-ink group-hover:bg-tint',
                )}
              >
                {o.label}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface SearchFilterPanelProps {
  params: SearchParams;
  facets: SearchFacetsDTO;
  signedIn: boolean;
  /** PUB-11: subject, paper and chapter are fixed by the page and a query field leads the panel. */
  lockScope?: boolean;
  onApplied?: () => void;
}

export function SearchFilterPanel({
  params,
  facets,
  signedIn,
  lockScope,
  onApplied,
}: SearchFilterPanelProps) {
  const { lang, c } = useStudent();
  const f = c.student.search.filters;
  const [d, setD] = useState<Draft>(() => {
    const { cursor, ...rest } = params;
    void cursor; // a draft is a new search: it never keeps a page cursor
    return rest;
  });
  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));

  const subject = facets.subjects.find((s) => s.slug === d.subject);
  const onlyPaper = subject?.papers.length === 1 ? subject.papers[0] : undefined;
  const paperSlug = d.paper ?? onlyPaper?.slug;
  const paper = subject?.papers.find((p) => p.slug === paperSlug);
  // টাইপ choices exist for the chapter the page was loaded with; another chapter offers them after applying.
  const topicsKnown = d.chapter !== undefined && d.chapter === params.chapter;
  const years = facets.years
    ? Array.from(
        { length: facets.years.max - facets.years.min + 1 },
        (_, i) => facets.years!.max - i,
      )
    : [];
  const yearOptions = [
    { value: ANY, label: f.any },
    ...years.map((y) => ({ value: String(y), label: formatCount(y, lang) })),
  ];

  // What "ফলাফল দেখাও" sends: the draft, tidied (a one-paper subject's paper, years in order, no guest status).
  const next: Draft = { ...d };
  if (next.subject && !next.paper && onlyPaper && next.chapter) next.paper = onlyPaper.slug;
  if (next.yearFrom && next.yearTo && next.yearFrom > next.yearTo)
    [next.yearFrom, next.yearTo] = [next.yearTo, next.yearFrom];
  if (!signedIn) delete next.my;
  if (next.q !== undefined && next.q.trim() === '') delete next.q;

  // A GET form to /search: the visible controls carry no name; the hidden fields are the search, in canonical order.
  return (
    <Form
      action={SEARCH_PATH}
      prefetch={false}
      onSubmit={() => onApplied?.()}
      className="flex flex-col gap-5"
      data-testid="search-filters"
    >
      {SEARCH_KEYS.map((k) =>
        next[k] === undefined ? null : (
          <input key={k} type="hidden" name={k} value={String(next[k])} />
        ),
      )}
      {lockScope && (
        <label className="flex flex-col gap-1">
          <span className="text-ui text-ink">{c.student.search.inputLabel}</span>
          <input
            type="search"
            value={d.q ?? ''}
            onChange={(e) => set({ q: e.target.value })}
            maxLength={200}
            enterKeyHint="search"
            placeholder={c.student.search.placeholder}
            className="h-12 rounded-pill border-[1.5px] border-control bg-surface px-4 text-ui text-ink"
          />
        </label>
      )}
      {!lockScope && (
        <>
          <SelectField
            label={f.subject}
            value={d.subject ?? ANY}
            onChange={(e) =>
              set({
                subject: e.target.value || undefined,
                paper: undefined,
                chapter: undefined,
                topic: undefined,
              })
            }
            options={[
              { value: ANY, label: f.any },
              ...facets.subjects.map((s) => ({ value: s.slug, label: s.nameBn })),
            ]}
          />
          {subject && !onlyPaper && (
            <SelectField
              label={f.paper}
              value={d.paper ?? ANY}
              onChange={(e) =>
                set({ paper: e.target.value || undefined, chapter: undefined, topic: undefined })
              }
              options={[
                { value: ANY, label: f.any },
                ...subject.papers.map((p) => ({
                  value: p.slug,
                  label: hscPaperName(subject, p, c.student),
                })),
              ]}
            />
          )}
          {subject && paper && (
            <SelectField
              label={f.chapter}
              value={d.chapter ?? ANY}
              onChange={(e) =>
                set({
                  paper: paper.slug,
                  chapter: e.target.value || undefined,
                  topic: undefined,
                })
              }
              options={[
                { value: ANY, label: f.any },
                ...paper.chapters.map((ch) => ({
                  value: ch.slug,
                  label: hscChapterName(ch, c.student, lang),
                })),
              ]}
            />
          )}
        </>
      )}
      {topicsKnown && facets.topics.length > 0 && (
        <SelectField
          label={f.topic}
          value={d.topic ?? ANY}
          onChange={(e) => set({ topic: e.target.value || undefined })}
          options={[
            { value: ANY, label: f.any },
            ...facets.topics.map((t) => ({ value: t.slug, label: cleanTopicName(t.nameBn) })),
          ]}
        />
      )}
      <Choice
        legend={f.type}

        value={d.type}
        onChange={(type) => set({ type })}
        options={[
          { value: ANY, label: f.any },
          { value: 'mcq', label: f.typeMcq },
          { value: 'cq', label: f.typeCq },
        ]}
      />
      {facets.boards.length > 0 && (
        <SelectField
          label={f.board}
          value={d.board ?? ANY}
          onChange={(e) => set({ board: e.target.value || undefined })}
          options={[
            { value: ANY, label: f.any },
            ...facets.boards.map((b) => ({ value: b.slug, label: b.nameBn })),
          ]}
        />
      )}
      {years.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            label={f.yearFrom}
            value={d.yearFrom ? String(d.yearFrom) : ANY}
            onChange={(e) => set({ yearFrom: e.target.value ? Number(e.target.value) : undefined })}
            options={yearOptions}
          />
          <SelectField
            label={f.yearTo}
            value={d.yearTo ? String(d.yearTo) : ANY}
            onChange={(e) => set({ yearTo: e.target.value ? Number(e.target.value) : undefined })}
            options={yearOptions}
          />
        </div>
      )}
      <label className="flex min-h-12 items-center gap-3 text-ui text-ink">
        <input
          type="checkbox"
          checked={d.has === '1'}
          onChange={(e) => set({ has: e.target.checked ? '1' : undefined })}
          className="size-5 accent-brand"
        />
        {f.has}
      </label>
      {signedIn && (
        <Choice
          legend={f.my}

          value={d.my}
          onChange={(my) => set({ my })}
          options={[
            { value: ANY, label: f.any },
            { value: 'unseen', label: f.myUnseen },
            { value: 'wrong', label: f.myWrong },
            { value: 'bookmarked', label: f.myBookmarked },
          ]}
        />
      )}
      {lockScope && facets.boards.length === 0 && (
        <p className="text-caption text-ink-muted">{f.moreOnSearch}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary">
          {f.apply}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() =>
            setD(
              lockScope
                ? { subject: params.subject, paper: params.paper, chapter: params.chapter }
                : { ...(d.q ? { q: d.q } : {}) },
            )
          }
        >
          {f.reset}
        </Button>
      </div>
    </Form>
  );
}

/** Phone/tablet bottom sheet around the panel (OV-08); a centred dialog from tablet up, as every overlay. */
export function SearchFiltersSheet({
  open,
  onClose,
  title,
  ...panel
}: SearchFilterPanelProps & { open: boolean; onClose: () => void; title?: string }) {
  const { c } = useStudent();
  return (
    <Dialog open={open} onClose={onClose} title={title ?? c.student.search.filters.title} wide>
      {open && <SearchFilterPanel {...panel} onApplied={onClose} />}
    </Dialog>
  );
}

// ───────── Active filter pills (PUB-13) ─────────

export interface FilterPill {
  id: string;
  label: string;
  remove: SearchFilterKey[];
}

/** One removable pill per active filter, labelled with real names (never a slug when the name is known). */
export function activeFilterPills(
  p: SearchParams,
  facets: SearchFacetsDTO,
  c: StudentCopy,
  lang: Lang,
  signedIn: boolean,
): FilterPill[] {
  const f = c.student.search.filters;
  const out: FilterPill[] = [];
  const subject = facets.subjects.find((s) => s.slug === p.subject);
  const paper = subject?.papers.find((x) => x.slug === p.paper);
  const chapter = paper?.chapters.find((x) => x.slug === p.chapter);
  if (p.subject)
    out.push({ id: 'subject', label: subject?.nameBn ?? p.subject, remove: ['subject'] });
  if (p.paper && !(subject?.papers.length === 1))
    out.push({
      id: 'paper',
      label: subject && paper ? hscPaperName(subject, paper, c.student) : p.paper,
      remove: ['paper'],
    });
  if (p.chapter)
    out.push({
      id: 'chapter',
      label: chapter ? hscChapterName(chapter, c.student, lang) : p.chapter,
      remove: ['chapter'],
    });
  if (p.topic) {
    const t = facets.topics.find((x) => x.slug === p.topic);
    out.push({ id: 'topic', label: t ? cleanTopicName(t.nameBn) : p.topic, remove: ['topic'] });
  }
  if (p.type)
    out.push({ id: 'type', label: p.type === 'mcq' ? f.typeMcq : f.typeCq, remove: ['type'] });
  if (p.board) {
    const b = facets.boards.find((x) => x.slug === p.board);
    out.push({ id: 'board', label: b?.nameBn ?? p.board, remove: ['board'] });
  }
  const y = (n: number) => formatCount(n, lang);
  if (p.yearFrom && p.yearTo)
    out.push({
      id: 'years',
      label:
        p.yearFrom === p.yearTo
          ? y(p.yearFrom)
          : fmt(f.yearRange, { from: y(p.yearFrom), to: y(p.yearTo) }),
      remove: ['yearFrom', 'yearTo'],
    });
  else if (p.yearFrom)
    out.push({
      id: 'years',
      label: fmt(f.yearSince, { year: y(p.yearFrom) }),
      remove: ['yearFrom'],
    });
  else if (p.yearTo)
    out.push({ id: 'years', label: fmt(f.yearUntil, { year: y(p.yearTo) }), remove: ['yearTo'] });
  if (p.has) out.push({ id: 'has', label: f.has, remove: ['has'] });
  if (p.my && signedIn)
    out.push({
      id: 'my',
      label: p.my === 'unseen' ? f.myUnseen : p.my === 'wrong' ? f.myWrong : f.myBookmarked,
      remove: ['my'],
    });
  return out;
}
